from __future__ import annotations

import json
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any

from .db import get_connection
from .models import (
    AttendanceCalcRequest,
    CreditsBacklogsCalcRequest,
    GraduationCalcRequest,
    PromotionCalcRequest,
    SgpaCgpaCalcRequest,
)


def _d(value: str | int | float) -> Decimal:
    try:
        return Decimal(str(value).strip())
    except (InvalidOperation, ValueError) as exc:
        raise ValueError(f"Invalid decimal input: {value}") from exc


def _q2(val: Decimal) -> Decimal:
    return val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def resolve_rule_version(
    *,
    institution_id: str,
    rule_version_id: str | None,
    programme: str,
    regulation_code: str,
    admission_batch: str,
) -> dict[str, Any]:
    with get_connection() as conn:
        if rule_version_id:
            row = conn.execute(
                """
                SELECT prv.*, d.title AS source_document_title, d.status AS source_document_status
                FROM policy_rule_versions prv
                LEFT JOIN documents d ON d.id = prv.source_document_id
                WHERE prv.id = ? AND prv.institution_id = ?
                """,
                (rule_version_id, institution_id),
            ).fetchone()
        else:
            row = conn.execute(
                """
                SELECT prv.*, d.title AS source_document_title, d.status AS source_document_status
                FROM policy_rule_versions prv
                LEFT JOIN documents d ON d.id = prv.source_document_id
                WHERE prv.institution_id = ?
                  AND prv.programme = ?
                  AND prv.regulation_code = ?
                  AND (prv.admission_batch = ? OR prv.admission_batch = 'ALL')
                  AND prv.is_active = 1
                ORDER BY CASE WHEN prv.admission_batch = ? THEN 0 ELSE 1 END, prv.created_at DESC
                LIMIT 1
                """,
                (institution_id, programme, regulation_code, admission_batch, admission_batch),
            ).fetchone()

    if row is None:
        raise ValueError(
            f"No verified policy rule version is active for {programme} / {regulation_code} / {admission_batch}."
        )

    item = dict(row)
    item["rules"] = json.loads(item.pop("rules_json"))
    return item


def _rule_provenance(rule_row: dict[str, Any]) -> dict[str, Any]:
    return {
        "rule_version_id": rule_row["id"],
        "version_label": rule_row["version_label"],
        "programme": rule_row["programme"],
        "regulation_code": rule_row["regulation_code"],
        "admission_batch": rule_row["admission_batch"],
        "source_document_id": rule_row.get("source_document_id"),
        "source_document_title": rule_row.get("source_document_title"),
        "source_page": rule_row.get("source_page"),
    }


def calculate_attendance(institution_id: str, req: AttendanceCalcRequest) -> dict[str, Any]:
    if req.classes_attended > req.classes_held:
        raise ValueError("Classes attended cannot exceed classes held")

    rule_row = resolve_rule_version(
        institution_id=institution_id,
        rule_version_id=req.rule_version_id,
        programme=req.programme,
        regulation_code=req.regulation_code,
        admission_batch=req.admission_batch,
    )
    att_rules = rule_row["rules"]["attendance"]
    min_regular = _d(att_rules["min_regular_pct"])
    min_condonation = _d(att_rules["min_condonation_pct"])
    condonation_fee = str(att_rules.get("condonation_fee", "N/A"))

    held = _d(req.classes_held)
    attended = _d(req.classes_attended)
    current_pct = _q2((attended / held) * Decimal("100"))

    projected_pct = current_pct
    if req.upcoming_classes > 0:
        proj_held = held + _d(req.upcoming_classes)
        proj_att = attended + _d(req.upcoming_classes)
        projected_pct = _q2((proj_att / proj_held) * Decimal("100"))

    if current_pct >= min_regular:
        eligibility = "ELIGIBLE"
        summary = f"Current attendance {current_pct}% meets the minimum {min_regular}% regular requirement."
    elif current_pct >= min_condonation and req.medical_certificate:
        eligibility = "CONDONATION_ELIGIBLE"
        summary = (
            f"Current attendance {current_pct}% is within the {min_condonation}%–{min_regular}% "
            f"condonation band with medical documentation (applicable fee: {condonation_fee})."
        )
    elif current_pct >= min_condonation:
        eligibility = "CONDONATION_REQUIRES_MEDICAL"
        summary = (
            f"Current attendance {current_pct}% is in the {min_condonation}%–{min_regular}% band; "
            f"medical/genuine grounds documentation and condonation fee ({condonation_fee}) are required."
        )
    else:
        eligibility = "DETAINED"
        summary = f"Current attendance {current_pct}% is below the {min_condonation}% condonation floor."

    # Exact integer classes needed to reach min_regular (75%) and min_condonation (65%)
    def classes_needed_for(target_pct: Decimal) -> int:
        if current_pct >= target_pct:
            return 0
        ratio = target_pct / Decimal("100")
        denom = Decimal("1") - ratio
        if denom <= 0:
            return 0
        numerator = ratio * held - attended
        if numerator <= 0:
            return 0
        # ceil(numerator / denom) using exact Decimal arithmetic
        q, r = divmod(numerator, denom)
        return int(q) + (1 if r > 0 else 0)

    needed_regular = classes_needed_for(min_regular)
    needed_condonation = classes_needed_for(min_condonation)

    return {
        "calculator": "attendance",
        "eligibility": eligibility,
        "summary": summary,
        "metrics": {
            "current_percentage": str(current_pct),
            "projected_percentage_if_all_attended": str(projected_pct),
            "min_regular_threshold": str(min_regular),
            "min_condonation_threshold": str(min_condonation),
            "classes_needed_for_regular": needed_regular,
            "classes_needed_for_condonation": needed_condonation,
            "condonation_fee": condonation_fee,
        },
        "steps": [
            f"current_percentage = ({attended} / {held}) * 100 = {current_pct}%",
            f"regular_threshold = {min_regular}%, condonation_floor = {min_condonation}%",
            f"classes_needed_for_regular = {needed_regular}",
        ],
        "provenance": _rule_provenance(rule_row),
    }


def calculate_credits_and_backlogs(
    institution_id: str, req: CreditsBacklogsCalcRequest
) -> dict[str, Any]:
    rule_row = resolve_rule_version(
        institution_id=institution_id,
        rule_version_id=req.rule_version_id,
        programme=req.programme,
        regulation_code=req.regulation_code,
        admission_batch=req.admission_batch,
    )
    reg = _d(req.registered_credits)
    earned = _d(req.earned_credits)
    if reg <= 0:
        raise ValueError("Registered credits must be greater than zero")
    if earned < 0 or earned > reg:
        raise ValueError("Earned credits must be between 0 and registered credits")

    deficit = _q2(reg - earned)
    pct = _q2((earned / reg) * Decimal("100"))
    grad_total = _d(rule_row["rules"]["graduation"]["total_required_credits"])
    remaining_for_degree = _q2(max(Decimal("0"), grad_total - earned))
    max_recommended_backlogs = int(
        rule_row["rules"].get("credits", {}).get("backlog_warning_threshold", 6)
    )

    standing = "GOOD_STANDING" if req.active_backlogs == 0 and deficit == 0 else (
        "ATTENTION_REQUIRED" if req.active_backlogs <= max_recommended_backlogs else "HIGH_BACKLOG_RISK"
    )

    return {
        "calculator": "credits_backlogs",
        "standing": standing,
        "summary": (
            f"Earned {earned} of {reg} registered credits ({pct}%), "
            f"credit deficit {deficit}, active backlogs {req.active_backlogs}."
        ),
        "metrics": {
            "registered_credits": str(_q2(reg)),
            "earned_credits": str(_q2(earned)),
            "credit_deficit": str(deficit),
            "credit_completion_pct": str(pct),
            "active_backlogs": req.active_backlogs,
            "remaining_credits_for_degree": str(remaining_for_degree),
            "degree_total_required_credits": str(grad_total),
        },
        "steps": [
            f"credit_deficit = {reg} - {earned} = {deficit}",
            f"credit_completion_pct = ({earned} / {reg}) * 100 = {pct}%",
            f"remaining_for_degree = max(0, {grad_total} - {earned}) = {remaining_for_degree}",
        ],
        "provenance": _rule_provenance(rule_row),
    }


def calculate_promotion(institution_id: str, req: PromotionCalcRequest) -> dict[str, Any]:
    rule_row = resolve_rule_version(
        institution_id=institution_id,
        rule_version_id=req.rule_version_id,
        programme=req.programme,
        regulation_code=req.regulation_code,
        admission_batch=req.admission_batch,
    )
    promo_rules = rule_row["rules"]["promotion"]
    earned = _d(req.earned_credits)

    stage_key = f"year_{req.current_year}_to_{req.current_year + 1}"
    stage_rule = promo_rules.get(stage_key)

    if stage_rule is None:
        return {
            "calculator": "promotion",
            "eligible": True,
            "stage": f"Year {req.current_year} (Final Year — governed by graduation rules)",
            "summary": "Final year does not have a year-to-year promotion gate; check Graduation Eligibility.",
            "metrics": {
                "earned_credits": str(_q2(earned)),
                "required_credits": "N/A",
                "shortfall": "0.00",
                "active_backlogs": req.active_backlogs,
            },
            "steps": ["Final year checks degree graduation requirements directly."],
            "provenance": _rule_provenance(rule_row),
        }

    # Support either explicit percentage of cumulative credits or fixed threshold
    if "fixed_min_credits" in stage_rule and stage_rule["fixed_min_credits"] is not None:
        required = _q2(_d(stage_rule["fixed_min_credits"]))
        basis_note = f"Fixed threshold {required} credits"
    else:
        pct_req = _d(stage_rule["min_credit_pct"])
        base_credits = (
            _d(req.required_cumulative_credits_upto_prev_year)
            if req.required_cumulative_credits_upto_prev_year
            else _d(stage_rule["reference_cumulative_credits"])
        )
        required = _q2((base_credits * pct_req) / Decimal("100"))
        basis_note = f"{pct_req}% of {base_credits} cumulative reference credits = {required}"

    max_backlogs = stage_rule.get("max_backlogs")
    credit_ok = earned >= required
    backlog_ok = True if max_backlogs is None else req.active_backlogs <= int(max_backlogs)
    eligible = credit_ok and backlog_ok
    shortfall = _q2(max(Decimal("0"), required - earned))

    return {
        "calculator": "promotion",
        "eligible": eligible,
        "stage": stage_rule["label"],
        "summary": (
            f"Eligible for {stage_rule['label']} ({earned} >= {required} required credits)."
            if eligible
            else f"Not yet eligible for {stage_rule['label']}: credit shortfall {shortfall} "
            f"(earned {earned} vs required {required})."
        ),
        "metrics": {
            "earned_credits": str(_q2(earned)),
            "required_credits": str(required),
            "shortfall": str(shortfall),
            "active_backlogs": req.active_backlogs,
            "max_backlogs_allowed": max_backlogs if max_backlogs is not None else "No separate cap",
        },
        "steps": [
            f"Stage rule: {stage_rule['label']} ({basis_note})",
            f"Earned credits check: {earned} >= {required} -> {credit_ok}",
            f"Backlog cap check: {req.active_backlogs} <= {max_backlogs} -> {backlog_ok}",
        ],
        "provenance": _rule_provenance(rule_row),
    }


def calculate_sgpa_cgpa(institution_id: str, req: SgpaCgpaCalcRequest) -> dict[str, Any]:
    rule_row = resolve_rule_version(
        institution_id=institution_id,
        rule_version_id=req.rule_version_id,
        programme=req.programme,
        regulation_code=req.regulation_code,
        admission_batch=req.admission_batch,
    )
    max_gp = _d(rule_row["rules"]["grading"]["max_grade_point"])
    min_pass_gp = _d(rule_row["rules"]["grading"]["min_pass_grade_point"])

    total_credits = Decimal("0")
    total_points = Decimal("0")
    failed_courses: list[str] = []
    steps: list[str] = []

    for item in req.courses:
        c = _d(item.credits)
        gp = _d(item.grade_point)
        if c <= 0:
            raise ValueError(f"Course {item.course_code}: credits must be > 0")
        if gp < 0 or gp > max_gp:
            raise ValueError(
                f"Course {item.course_code}: grade point {gp} out of scale 0..{max_gp}"
            )
        if gp < min_pass_gp:
            failed_courses.append(item.course_code)
        weighted = c * gp
        total_credits += c
        total_points += weighted
        steps.append(f"{item.course_code}: {c} credits x {gp} GP = {weighted}")

    sgpa = _q2(total_points / total_credits)

    cgpa = sgpa
    cumulative_credits = total_credits
    if req.prior_cgpa and req.prior_credits:
        p_cgpa = _d(req.prior_cgpa)
        p_cred = _d(req.prior_credits)
        if p_cred > 0:
            if p_cgpa < 0 or p_cgpa > max_gp:
                raise ValueError(f"Prior CGPA {p_cgpa} out of scale 0..{max_gp}")
            cumulative_credits = p_cred + total_credits
            cgpa = _q2(((p_cgpa * p_cred) + total_points) / cumulative_credits)
            steps.append(
                f"Cumulative CGPA: (({p_cgpa} * {p_cred}) + {total_points}) / {cumulative_credits} = {cgpa}"
            )

    # Approximate equivalent percentage formula from verified rule if configured
    pct_offset = _d(rule_row["rules"]["grading"].get("cgpa_to_pct_offset", "0.5"))
    equiv_pct = _q2(max(Decimal("0"), (cgpa - pct_offset) * Decimal("10")))

    return {
        "calculator": "sgpa_cgpa",
        "summary": (
            f"Semester SGPA: {sgpa} across {total_credits} credits; "
            f"Cumulative CGPA: {cgpa} (Equiv. {equiv_pct}%)."
        ),
        "metrics": {
            "sgpa": str(sgpa),
            "cgpa": str(cgpa),
            "semester_credits": str(_q2(total_credits)),
            "cumulative_credits": str(_q2(cumulative_credits)),
            "weighted_grade_points": str(_q2(total_points)),
            "equivalent_percentage": str(equiv_pct),
            "failed_courses": failed_courses,
        },
        "steps": steps,
        "provenance": _rule_provenance(rule_row),
    }


def calculate_graduation(institution_id: str, req: GraduationCalcRequest) -> dict[str, Any]:
    rule_row = resolve_rule_version(
        institution_id=institution_id,
        rule_version_id=req.rule_version_id,
        programme=req.programme,
        regulation_code=req.regulation_code,
        admission_batch=req.admission_batch,
    )
    grad_rules = rule_row["rules"]["graduation"]
    req_credits = _d(grad_rules["total_required_credits"])
    min_cgpa = _d(grad_rules["min_cgpa"])
    earned = _d(req.total_earned_credits)
    cgpa = _d(req.cgpa)

    credit_ok = earned >= req_credits
    cgpa_ok = cgpa >= min_cgpa
    backlog_ok = req.active_backlogs == 0
    non_credit_ok = req.mandatory_non_credit_completed
    eligible = credit_ok and cgpa_ok and backlog_ok and non_credit_ok

    # Award of class from verified policy rule bands
    award_class = "Not Eligible"
    if eligible:
        for band in grad_rules.get("award_classes", []):
            if cgpa >= _d(band["min_cgpa"]):
                award_class = band["label"]
                break

    blockers: list[str] = []
    if not credit_ok:
        blockers.append(f"Credit shortfall of {_q2(req_credits - earned)} credits")
    if not cgpa_ok:
        blockers.append(f"CGPA {cgpa} is below minimum {min_cgpa}")
    if not backlog_ok:
        blockers.append(f"{req.active_backlogs} active backlog(s) remain")
    if not non_credit_ok:
        blockers.append("Mandatory non-credit courses are incomplete")

    return {
        "calculator": "graduation",
        "eligible": eligible,
        "award_class": award_class,
        "summary": (
            f"Eligible for degree award ({award_class}) with {earned} credits and CGPA {cgpa}."
            if eligible
            else f"Not yet eligible for graduation: {'; '.join(blockers)}."
        ),
        "metrics": {
            "total_earned_credits": str(_q2(earned)),
            "required_credits": str(req_credits),
            "cgpa": str(_q2(cgpa)),
            "minimum_cgpa": str(min_cgpa),
            "active_backlogs": req.active_backlogs,
            "mandatory_non_credit_completed": req.mandatory_non_credit_completed,
            "award_class": award_class,
            "blockers": blockers,
        },
        "steps": [
            f"Credits: {earned} >= {req_credits} -> {credit_ok}",
            f"CGPA: {cgpa} >= {min_cgpa} -> {cgpa_ok}",
            f"Zero active backlogs: {req.active_backlogs} == 0 -> {backlog_ok}",
            f"Mandatory non-credit courses: {non_credit_ok}",
        ],
        "provenance": _rule_provenance(rule_row),
    }
