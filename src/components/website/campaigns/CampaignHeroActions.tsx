"use client";

import Link from "next/link";

import { CampaignPrimaryActions } from "@/components/website/campaigns/CampaignPrimaryActions";
import { useDonation } from "@/context/DonationContext";

export function CampaignHeroActions({
  campaignId,
  donationsEnabled,
  primaryLabel,
  primaryUrl,
}: {
  campaignId: string;
  donationsEnabled: boolean;
  primaryLabel: string;
  primaryUrl: string;
}) {
  const { openModal, isModalOpen } = useDonation();

  return (
    <div className="campaign-hero-actions">
      <CampaignPrimaryActions
        primaryLabel={primaryLabel}
        primaryUrl={primaryUrl}
        campaignId={campaignId}
        donationsEnabled={donationsEnabled}
        className="campaign-hero-donate-btn"
      />
      <Link href="#campaign-story" className="campaign-hero-message-btn">
        <i className="fa-regular fa-file-lines" aria-hidden />
        View full details
      </Link>
      {donationsEnabled && !isModalOpen ? (
        <button
          type="button"
          className="campaign-hero-message-btn"
          onClick={() => openModal(campaignId)}
        >
          <i className="fa-solid fa-hand-holding-heart" aria-hidden />
          Back to donation
        </button>
      ) : null}
      <Link href="#campaign-comments-panel" className="campaign-hero-message-btn">
        <i className="fa-regular fa-comments" aria-hidden />
        Leave a message
      </Link>
    </div>
  );
}
