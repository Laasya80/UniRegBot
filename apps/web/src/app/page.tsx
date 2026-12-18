"use client";

import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { DemoAccount, UserProfile } from "@/lib/types";
import { PortalShell } from "@/components/PortalShell";
import { SignInView } from "@/components/SignInView";

export default function HomePage() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.allSettled([api.me(), api.demoAccounts()])
      .then(([meRes, demoRes]) => {
        if (!active) return;
        if (meRes.status === "fulfilled") {
          setUser(meRes.value);
        }
        if (demoRes.status === "fulfilled") {
          setDemoAccounts(demoRes.value.accounts);
        }
      })
      .finally(() => {
        if (active) setBooting(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async (email: string, password: string) => {
    const res = await api.login(email, password);
    setUser(res.user);
  };

  const handleLogout = async () => {
    await api.logout();
    setUser(null);
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-xs text-slate-500">
        Initializing UniRegBot workspace...
      </div>
    );
  }

  if (!user) {
    return <SignInView demoAccounts={demoAccounts} onLogin={handleLogin} />;
  }

  return <PortalShell user={user} onLogout={handleLogout} />;
}
