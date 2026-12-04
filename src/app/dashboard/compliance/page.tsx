import React from "react";
import { Topbar } from "@/components/layout/Topbar";
import { getComplianceNoticeSettings } from "@/lib/compliance-notice-data";
import { createClient } from "@/lib/supabase/server";
import { ComplianceNoticeForm } from "./ComplianceNoticeForm";

export default async function ComplianceNoticePage() {
  const [settings, supabase] = await Promise.all([
    getComplianceNoticeSettings(),
    createClient(),
  ]);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: profile, error: profileError } = user
    ? await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()
    : { data: null, error: null };

  if (profileError) throw new Error(profileError.message);

  return (
    <div className="w-full max-w-full">
      <Topbar
        title="Compliance notice"
        subtitle="The zero-tolerance poster visitors see when they open the homepage"
      />

      <section className="mt-6">
        <ComplianceNoticeForm initial={settings} canUpload={profile?.role === "admin"} />
      </section>
    </div>
  );
}
