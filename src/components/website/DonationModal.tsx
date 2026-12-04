"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { createClient } from "@/lib/supabase/client";
import { createDonationSession } from "@/app/actions/stripe";
import { recordPendingOfflineDonation } from "@/app/actions/donations";
import {
  Loader2,
  Heart,
  CreditCard,
  ChevronRight,
  Check,
  ChevronLeft,
  ChevronUp,
  ChevronDown,
  Calendar,
  ImageIcon,
  Landmark,
  Smartphone,
  Wifi,
  X,
} from "lucide-react";
import {
  frequencyChoicesForCampaign,
  selectionToCheckoutRecurrence,
  isFundraisingEnded,
  type DonationFrequencySelection,
} from "@/lib/donation-frequency";
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHOD_HINTS,
  recurringRequiresStripe,
  getBankTransferInstructions,
  getMtnInstructions,
  getAirtelInstructions,
  type DonationPaymentMethod,
} from "@/lib/donation-payment-methods";
import { mapCommunityCampaignToModalRow } from "@/lib/community-campaign-donation-map";
import { DonationReachOut } from "@/components/website/DonationReachOut";
import {
  DONATION_GIVING_DEFAULTS,
  parseDonationGivingSettings,
  type DonationGivingSettings,
} from "@/lib/donation-giving";

type FlowStep = "pick" | "detail" | "gift" | "details" | "pay" | "reach";
type DonorType = "individual" | "organization";

const PAY_METHOD_ORDER: DonationPaymentMethod[] = [
  "stripe",
  "bank_transfer",
  "mtn_momo",
  "airtel_money",
];

const PAY_METHOD_ICONS: Record<DonationPaymentMethod, typeof CreditCard> = {
  stripe: CreditCard,
  bank_transfer: Landmark,
  mtn_momo: Smartphone,
  airtel_money: Wifi,
  card_contact: CreditCard,
  paypal: Wifi,
};

type DonatePath = "general" | "project";

function ModalGridImage({ src, alt }: { src: string; alt: string }) {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  if (error) {
    return <div className="dimg-placeholder flex items-center justify-center text-zinc-400 opacity-20" aria-hidden><ImageIcon size={32} /></div>;
  }

  return (
    <>
      {!loaded && <div className="dimg-placeholder animate-pulse" style={{ position: 'absolute', inset: 0, zIndex: 1 }} />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        onLoad={() => setLoaded(true)}
        onError={() => setError(true)}
        style={{ opacity: loaded ? 1 : 0, transition: 'opacity 0.3s ease', width: '100%', height: '100%', objectFit: 'cover' }}
      />
    </>
  );
}

interface DonationModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCampaignId?: string | null;
  initialError?: string | null;
}

type GalleryItem = { url: string; alt?: string; sort_order?: number };

function parseGallery(raw: unknown): GalleryItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is GalleryItem => Boolean(x) && typeof (x as GalleryItem).url === "string")
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
}

function stripTags(html: string) {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function campaignExcerpt(c: Record<string, unknown>): string {
  const html = typeof c.description_html === "string" ? c.description_html : "";
  const plain = typeof c.description === "string" ? c.description : "";
  const s = stripTags(html);
  if (s) return s.length > 140 ? `${s.slice(0, 137)}…` : s;
  return plain.length > 140 ? `${plain.slice(0, 137)}…` : plain;
}

/** Deduplicate published campaigns by id (CMS is the single source of truth). */
function uniqueCampaigns(list: Record<string, unknown>[]): Record<string, unknown>[] {
  const seen = new Set<string>();
  const out: Record<string, unknown>[] = [];
  for (const row of list) {
    const id = typeof row.id === "string" ? row.id : "";
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(row);
  }
  return out;
}

export default function DonationModal({
  isOpen,
  onClose,
  initialCampaignId,
  initialError,
}: DonationModalProps) {
  const [phase, setPhase] = useState<FlowStep>("pick");
  const [giving, setGiving] = useState<DonationGivingSettings>(DONATION_GIVING_DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [campaigns, setCampaigns] = useState<Record<string, unknown>[]>([]);
  const [selectedCampaign, setSelectedCampaign] = useState<Record<string, unknown> | null>(null);
  const [donatePath, setDonatePath] = useState<DonatePath>("general");
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [amount, setAmount] = useState<string>("");
  const [donorName, setDonorName] = useState("");
  const [donorEmail, setDonorEmail] = useState("");
  const [donorType, setDonorType] = useState<DonorType>("individual");
  const [organizationName, setOrganizationName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [donorMessage, setDonorMessage] = useState("");
  const [frequencyId, setFrequencyId] = useState<string>("one_time");
  const [paymentMethod, setPaymentMethod] = useState<DonationPaymentMethod>("stripe");
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const formAreaRef = useRef<HTMLDivElement>(null);
  const [isScrolledToBottom, setIsScrolledToBottom] = useState(false);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  function handleScroll() {
    if (!formAreaRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = formAreaRef.current;
    setIsScrolledToBottom(scrollHeight - scrollTop <= clientHeight + 10);
  }

  function scrollFormTop() {
    formAreaRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleCloseClick() {
    /** Always confirm before leaving the donation flow. */
    setShowCloseConfirm(true);
  }

  const flowSteps = useMemo((): FlowStep[] => {
    if (!giving.online_payments_enabled) return ["pick", "reach"];
    const showDetail = Boolean(selectedCampaign && selectedCampaign.id);
    return showDetail
      ? ["pick", "detail", "gift", "details", "pay"]
      : ["pick", "gift", "details", "pay"];
  }, [giving.online_payments_enabled, selectedCampaign]);

  const stepDisplayIndex = useMemo(() => {
    const idx = flowSteps.indexOf(phase);
    return idx >= 0 ? idx + 1 : 1;
  }, [flowSteps, phase]);

  const stepDisplayTotal = flowSteps.length;

  const gallery = useMemo(
    () => parseGallery(selectedCampaign?.gallery_images),
    [selectedCampaign]
  );

  /**
   * Left panel images only for a specific project that has a gallery.
   * General / local / empty galleries → no image panel (form goes full width).
   */
  const projectPanelImages = useMemo(() => {
    if (donatePath !== "project" || !selectedCampaign?.id) return [];
    const name = String(selectedCampaign.name || "Campaign");
    return gallery
      .filter((img) => Boolean(img.url?.trim()))
      .map((img, i) => ({
        url: img.url,
        alt: img.alt || name,
        id: `${String(selectedCampaign.id)}-${i}`,
      }));
  }, [donatePath, selectedCampaign, gallery]);

  const showImagePanel = projectPanelImages.length > 0;

  const freqChoices = useMemo(() => {
    if (!selectedCampaign?.id) {
      return frequencyChoicesForCampaign(null);
    }
    return frequencyChoicesForCampaign(selectedCampaign as never);
  }, [selectedCampaign]);

  const selectedFrequency: DonationFrequencySelection = useMemo(() => {
    const f =
      freqChoices.find((c) => c.id === frequencyId) ??
      freqChoices[0] ?? {
        id: "one_time",
        label: "One-time",
        selection: { kind: "one_time" as const },
      };
    return f.selection;
  }, [freqChoices, frequencyId]);

  const allowOfflinePayment = useMemo(
    () => !recurringRequiresStripe(selectedFrequency),
    [selectedFrequency]
  );

  function isPaymentTileActive(id: DonationPaymentMethod): boolean {
    if (recurringRequiresStripe(selectedFrequency)) return id === "stripe";
    return paymentMethod === id;
  }

  const bankInfo = useMemo(() => getBankTransferInstructions(), []);
  const mtnText = useMemo(() => getMtnInstructions(), []);
  const airtelText = useMemo(() => getAirtelInstructions(), []);

  /** Helper: lock body scroll while preserving scrollbar width to prevent layout shift */
  function lockBodyScroll() {
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
  }
  function unlockBodyScroll() {
    document.body.style.overflow = "";
    document.body.style.paddingRight = "";
  }

  /* eslint-disable react-hooks/set-state-in-effect -- sync reset when sheet opens; fetches campaigns */
  useEffect(() => {
    if (!isOpen) {
      unlockBodyScroll();
      const t = setTimeout(() => {
        setPhase("pick");
        setAmount("");
        setDonorName("");
        setDonorEmail("");
        setDonorType("individual");
        setOrganizationName("");
        setContactPerson("");
        setPhone("");
        setAddress("");
        setDonorMessage("");
        setFrequencyId("one_time");
        setPaymentMethod("stripe");
        setAcceptedPrivacy(false);
        setAcceptedTerms(false);
        setGalleryIndex(0);
        setError(null);
        setSelectedCampaign(null);
        setDonatePath("general");
      }, 280);
      return () => clearTimeout(t);
    }

    lockBodyScroll();
    setPhase("pick");
    setAmount("");
    setDonorName("");
    setDonorEmail("");
    setDonorType("individual");
    setOrganizationName("");
    setContactPerson("");
    setPhone("");
    setAddress("");
    setDonorMessage("");
    setFrequencyId("one_time");
    setPaymentMethod("stripe");
    setAcceptedPrivacy(false);
    setAcceptedTerms(false);
    setGalleryIndex(0);
    setDonatePath("general");

    void (async () => {
      const supabase = createClient();
      setLoading(true);
      try {
        const givingPromise = supabase
          .from("donation_giving_settings")
          .select("id, online_payments_enabled, title, message, contact_email, contact_phone, mtn_code")
          .limit(1)
          .maybeSingle();

        let campaignResult = await supabase
          .from("community_campaigns")
          .select("*")
          .eq("donations_enabled", true)
          .eq("status", "published")
          .order("sort_order", { ascending: true })
          .order("published_at", { ascending: false });

        if (campaignResult.error && /sort_order/i.test(campaignResult.error.message)) {
          campaignResult = await supabase
            .from("community_campaigns")
            .select("*")
            .eq("donations_enabled", true)
            .eq("status", "published")
            .order("published_at", { ascending: false });
        }

        const givingResult = await givingPromise;

        if (campaignResult.error) throw campaignResult.error;

        const givingSettings = givingResult.error
          ? { ...DONATION_GIVING_DEFAULTS }
          : parseDonationGivingSettings(givingResult.data);
        setGiving(givingSettings);
        const paymentsOn = givingSettings.online_payments_enabled;

        const list = uniqueCampaigns(
          ((campaignResult.data || []) as Record<string, unknown>[]).map(mapCommunityCampaignToModalRow),
        );
        setCampaigns(list);

        if (initialCampaignId) {
          const found = list.find((c) => String(c.id) === String(initialCampaignId));
          if (found) {
            setSelectedCampaign(found);
            setDonatePath("project");
            setPhase(paymentsOn ? "detail" : "reach");
          } else {
            setSelectedCampaign(list[0] ?? null);
            setDonatePath(list[0]?.id ? "project" : "general");
            setPhase("pick");
          }
        } else {
          setSelectedCampaign(list[0] ?? null);
          setDonatePath(list[0]?.id ? "project" : "general");
          setPhase("pick");
        }
      } catch (err) {
        console.error("Error loading campaigns:", err);
      } finally {
        setLoading(false);
      }
    })();
  }, [isOpen, initialCampaignId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  function goNextFromPick() {
    setError(null);
    if (!selectedCampaign?.id) {
      setError("Please choose a cause to continue.");
      return;
    }
    if (isFundraisingEnded(selectedCampaign.fundraising_end_at as string | null)) {
      setError("This campaign is no longer accepting donations.");
      return;
    }
    setDonatePath("project");
    setGalleryIndex(0);
    setPhase(giving.online_payments_enabled ? "detail" : "reach");
    scrollFormTop();
  }

  function goNextFromDetail() {
    setError(null);
    if (isFundraisingEnded(selectedCampaign?.fundraising_end_at as string | null)) {
      setError("This campaign is no longer accepting donations.");
      return;
    }
    setFrequencyId(frequencyChoicesForCampaign(selectedCampaign as never)[0]?.id ?? "one_time");
    setPhase("gift");
    scrollFormTop();
  }

  function goNextFromGift() {
    setError(null);
    if (!amount || Number.isNaN(parseInt(amount, 10)) || parseInt(amount, 10) < 1000) {
      setError("Minimum donation is 1,000 RWF.");
      return;
    }
    setPhase("details");
    scrollFormTop();
  }

  function goNextFromDetails() {
    setError(null);
    if (donorType === "organization") {
      if (!organizationName.trim()) {
        setError("Please enter your organization name.");
        return;
      }
      if (!contactPerson.trim()) {
        setError("Please enter a contact person.");
        return;
      }
    } else if (!donorName.trim()) {
      setError("Please enter your full name.");
      return;
    }
    if (!donorEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(donorEmail.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!acceptedPrivacy) {
      setError("Please confirm you have read and agreed to the Privacy Policy.");
      return;
    }
    if (!acceptedTerms) {
      setError("Please confirm you have read and agreed to the Terms & Conditions.");
      return;
    }
    if (recurringRequiresStripe(selectedFrequency)) {
      setPaymentMethod("stripe");
    }
    setPhase("pay");
    scrollFormTop();
  }

  function goBack() {
    setError(null);
    if (phase === "reach") {
      setPhase("pick");
      scrollFormTop();
      return;
    }
    if (phase === "pay") {
      setPhase("details");
      scrollFormTop();
      return;
    }
    if (phase === "details") {
      setPhase("gift");
      scrollFormTop();
      return;
    }
    if (phase === "gift") {
      if (selectedCampaign?.id) setPhase("detail");
      else setPhase("pick");
      scrollFormTop();
      return;
    }
    if (phase === "detail") {
      setPhase("pick");
      scrollFormTop();
    }
  }

  function goToStep(target: FlowStep) {
    setError(null);
    if (flowSteps.indexOf(target) < flowSteps.indexOf(phase)) {
      setPhase(target);
      scrollFormTop();
    }
  }

  async function handlePayment() {
    if (!acceptedPrivacy || !acceptedTerms) {
      setError("Please accept the Privacy Policy and Terms & Conditions before continuing.");
      setPhase("details");
      scrollFormTop();
      return;
    }
    if (donorType === "organization") {
      if (!organizationName.trim()) {
        setError("Please enter your organization name.");
        return;
      }
      if (!contactPerson.trim()) {
        setError("Please enter a contact person.");
        return;
      }
    } else if (!donorName.trim()) {
      setError("Please enter your full name.");
      return;
    }
    if (!donorEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(donorEmail.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!amount || Number.isNaN(parseInt(amount, 10)) || parseInt(amount, 10) < 1000) {
      setError("Minimum donation is 1,000 RWF.");
      return;
    }

    const recurrence = selectionToCheckoutRecurrence(
      selectedFrequency,
      (selectedCampaign?.recurring_commitment_months as number | null | undefined) ?? null
    );

    const pm: DonationPaymentMethod = recurringRequiresStripe(selectedFrequency)
      ? "stripe"
      : paymentMethod;

    const amt = parseInt(amount, 10);
    const campaignName = String(selectedCampaign?.name || "General Donation");
    const campaignId = (selectedCampaign?.id as string | undefined) || undefined;
    const donorTypeValue: "individual" | "organization" = donorType;
    const normalizedOrganizationName =
      donorTypeValue === "organization" ? organizationName.trim() : undefined;
    const normalizedOrganizationContact =
      donorTypeValue === "organization" ? contactPerson.trim() : undefined;
    const normalizedPhone = phone.trim() || undefined;
    const normalizedAddress = address.trim() || undefined;

    setSubmitting(true);
    setError(null);
    try {
      if (pm !== "stripe") {
        const result = await recordPendingOfflineDonation({
          amount: amt,
          donorName:
            donorTypeValue === "organization"
              ? `${organizationName.trim()} (${contactPerson.trim()})`
              : donorName.trim(),
          donorEmail: donorEmail.trim(),
          donorMessage: donorMessage.trim(),
          communityCampaignId: campaignId,
          campaignName,
          paymentMethod: pm,
          donorType: donorTypeValue,
          organizationName: normalizedOrganizationName,
          organizationContactName: normalizedOrganizationContact,
          donorPhone: normalizedPhone,
          donorAddress: normalizedAddress,
        });
        if (result.error) throw new Error(result.error);
        window.location.href = `${window.location.origin}/donations/success?pending=1&method=${encodeURIComponent(pm)}`;
        return;
      }

      const checkoutDonorName =
        donorType === "organization"
          ? `${organizationName.trim()} (${contactPerson.trim() || "Organization contact"})`
          : donorName.trim();

      const result = await createDonationSession({
        amount: amt,
        communityCampaignId: campaignId,
        campaignName,
        successUrl: `${window.location.origin}/donations/success`,
        cancelUrl: `${window.location.href.split("?")[0]}?donation_cancelled=true`,
        donorEmail: donorEmail.trim(),
        donorName: checkoutDonorName,
        donorMessage: donorMessage.trim(),
        donorType: donorTypeValue,
        organizationName: normalizedOrganizationName,
        organizationContactName: normalizedOrganizationContact,
        donorPhone: normalizedPhone,
        donorAddress: normalizedAddress,
        recurrence,
      });

      if (result.error) throw new Error(result.error);
      if (!result.url) throw new Error("Unable to start secure checkout. Please try again.");
      window.location.href = result.url;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setSubmitting(false);
    }
  }

  const ended = selectedCampaign?.id
    ? isFundraisingEnded(selectedCampaign.fundraising_end_at as string | null)
    : false;

  const htmlDescription =
    typeof selectedCampaign?.description_html === "string" &&
    selectedCampaign.description_html.trim()
      ? selectedCampaign.description_html
      : null;
  const plainFallback =
    typeof selectedCampaign?.description === "string" ? selectedCampaign.description : "";

  /** Return a CSS class that gives each grid image a different block size */
  function imgSizeClass(index: number): string {
    const mod = index % 9;
    if (mod === 0 || mod === 5) return 'dimg dimg-tall';
    if (mod === 1 || mod === 6) return 'dimg dimg-wide';
    if (mod === 2 || mod === 7) return 'dimg dimg-lg';
    return 'dimg dimg-sm';
  }

  const displayImages = projectPanelImages.slice(0, 12);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="donation-modal-overlay donation-modal-scope"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="donation-modal-container">
            <div className={`donation-modal-content${showImagePanel ? "" : " is-form-only"}`}>
              {/* ─── Image Panel: only for specific projects with gallery images ─── */}
              {showImagePanel ? (
              <div className="donation-modal-image-panel">
                <div className="dimg-grid">
                  {displayImages.map((img, i) => (
                    <div 
                      key={img.id} 
                      className={`${imgSizeClass(i)} cursor-pointer`}
                      onClick={() => setLightboxIndex(i)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setLightboxIndex(i);
                        }
                      }}
                    >
                      {img.url ? (
                        <ModalGridImage src={img.url} alt={img.alt} />
                      ) : (
                        <div className="dimg-placeholder" />
                      )}
                    </div>
                  ))}
                </div>

                <AnimatePresence>
                  {lightboxIndex !== null && (
                    <motion.div 
                      className="fixed inset-0 z-[10000] bg-black/95 flex items-center justify-center"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                    >
                      <button 
                        className="absolute top-6 right-6 text-white/70 hover:text-white transition-colors z-10"
                        onClick={() => setLightboxIndex(null)}
                      >
                        <X size={36} />
                      </button>

                      <button 
                        className="absolute left-6 top-1/2 -translate-y-1/2 text-white/50 hover:text-white transition-colors z-10"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLightboxIndex(prev => prev! > 0 ? prev! - 1 : displayImages.length - 1);
                        }}
                      >
                        <ChevronLeft size={48} />
                      </button>

                      <img 
                        src={displayImages[lightboxIndex].url} 
                        alt={displayImages[lightboxIndex].alt || "Gallery image"}
                        className="max-h-[90vh] max-w-[90vw] object-contain select-none"
                      />

                      <button 
                        className="absolute right-6 top-1/2 -translate-y-1/2 text-white/50 hover:text-white transition-colors z-10"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLightboxIndex(prev => prev! < displayImages.length - 1 ? prev! + 1 : 0);
                        }}
                      >
                        <ChevronRight size={48} />
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
                <div className="dimg-overlay" />
                <div className="dimg-quote">
                  <span className="dimg-quote-icon">"</span>
                  <p>Your generosity transforms lives every day.</p>
                </div>
              </div>
              ) : null}

              {/* ─── Form Area (full width when no project gallery) ─── */}
              <div 
                className="donation-modal-form-area relative" 
                ref={formAreaRef} 
                onScroll={handleScroll}
                data-lenis-prevent
                data-lenis-prevent-wheel
                onWheel={(e) => {
                  // Keep touchpad/mouse wheel scrolling inside the form pane
                  const el = formAreaRef.current;
                  if (!el) return;
                  if (el.scrollHeight <= el.clientHeight + 1) return;
                  e.stopPropagation();
                }}
                style={{ padding: 0 }}
              >
                <div className="donation-sheet-head sticky top-0 z-[60] bg-white">
                  <div className="donation-sheet-head__brand">
                    <img src="/img/logo_bg.webp" alt="Caritas Rwanda" className="donation-sheet-head__logo" />
                    <button
                      type="button"
                      className="flex h-10 w-10 items-center justify-center rounded-full text-stone-400 transition-colors hover:bg-stone-100 hover:text-stone-800"
                      onClick={handleCloseClick}
                      aria-label="Close"
                    >
                      <X size={20} strokeWidth={2} />
                    </button>
                  </div>

                  <div className="donation-sheet-head__nav">
                    <div>
                      {phase !== "pick" && (
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-stone-400 transition-colors hover:text-stone-800"
                          onClick={goBack}
                        >
                          <ChevronLeft size={15} strokeWidth={2} />
                          Back
                        </button>
                      )}
                    </div>

                    <div className="form-steps-indicator donation-form-steps-wide" style={{ marginBottom: 0, marginTop: 0 }}>
                      {Array.from({ length: stepDisplayTotal }, (_, i) => {
                        const canClick = i < stepDisplayIndex - 1;
                        return (
                          <div
                            key={i}
                            className={`donation-step-track${canClick ? " is-clickable" : ""}`}
                            onClick={canClick ? () => goToStep(flowSteps[i]) : undefined}
                            role={canClick ? "button" : undefined}
                            tabIndex={canClick ? 0 : undefined}
                            onKeyDown={
                              canClick
                                ? (e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      goToStep(flowSteps[i]);
                                    }
                                  }
                                : undefined
                            }
                            aria-label={canClick ? `Go back to step ${i + 1}` : undefined}
                          >
                            <div className={`step-dot ${stepDisplayIndex >= i + 1 ? "active" : ""}`}>
                              {i + 1}
                            </div>
                            {i < stepDisplayTotal - 1 ? <div className="step-line" /> : null}
                          </div>
                        );
                      })}
                    </div>

                    <div />
                  </div>
                </div>

                <div className="donation-sheet-body">

                {phase === "pick" && (
                  <motion.div
                    className="form-step"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    key="pick"
                  >
                    <h2 className="step-title">
                      Choose a <span>Cause</span>
                    </h2>
                    <p className="step-description">Select where you would like your contribution to go.</p>

                    {loading ? (
                      <div className="loading-state">
                        <Loader2 className="animate-spin" size={32} />
                      </div>
                    ) : campaigns.length === 0 ? (
                      <p className="step-description">No donation causes are published yet.</p>
                    ) : (
                      <div className="campaign-selection">
                        {campaigns.map((campaign) => {
                          const id = campaign.id as string;
                          const cEnded = isFundraisingEnded(campaign.fundraising_end_at as string | null);
                          const isGeneral = /general/i.test(String(campaign.name || ""));
                          return (
                            <button
                              key={id}
                              type="button"
                              disabled={cEnded}
                              className={`campaign-card ${selectedCampaign?.id === id ? "selected" : ""} ${
                                cEnded ? "opacity-50 cursor-not-allowed" : ""
                              }`}
                              onClick={() => {
                                if (cEnded) return;
                                setSelectedCampaign(campaign);
                                setDonatePath("project");
                                setError(null);
                                if (!giving.online_payments_enabled) {
                                  setPhase("reach");
                                  scrollFormTop();
                                }
                              }}
                            >
                              <div className="card-check">
                                <Check size={14} />
                              </div>
                              <div className="card-icon">
                                {isGeneral ? <Heart size={20} /> : <CreditCard size={20} />}
                              </div>
                              <div className="card-text">
                                <h4>{String(campaign.name)}</h4>
                                <p className="line-clamp-2">{campaignExcerpt(campaign)}</p>
                                {cEnded ? (
                                  <span className="text-[10px] font-bold text-amber-700">
                                    Fundraising ended
                                  </span>
                                ) : null}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {error && phase === "pick" ? (
                      <div className="donation-error-msg" style={{ marginTop: "1rem" }}>
                        {error}
                      </div>
                    ) : null}

                    <div className="step-actions">
                      <button
                        type="button"
                        className="btn-donation-next"
                        onClick={goNextFromPick}
                        disabled={loading || !selectedCampaign?.id}
                      >
                        {giving.online_payments_enabled ? "View campaign" : "See how to give"}{" "}
                        <ChevronRight size={18} />
                      </button>
                    </div>
                  </motion.div>
                )}

                {phase === "detail" && selectedCampaign?.id && (
                  <motion.div
                    className="form-step"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    key="detail"
                  >
                    <h2 className="step-title">
                      <span>{String(selectedCampaign.name)}</span>
                    </h2>
                    <p className="step-description">Read about this campaign before you give.</p>

                    {ended ? (
                      <div className="donation-error-msg">This campaign is no longer accepting donations.</div>
                    ) : null}

                    {gallery.length > 0 ? (
                      <div className="donation-campaign-gallery">
                        <div className="donation-gallery-frame">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={gallery[galleryIndex]?.url}
                            alt={gallery[galleryIndex]?.alt || String(selectedCampaign.name)}
                            className="donation-gallery-img"
                          />
                          {gallery.length > 1 ? (
                            <>
                              <button
                                type="button"
                                className="donation-gallery-nav donation-gallery-prev"
                                aria-label="Previous image"
                                onClick={() =>
                                  setGalleryIndex((i) => (i - 1 + gallery.length) % gallery.length)
                                }
                              >
                                ‹
                              </button>
                              <button
                                type="button"
                                className="donation-gallery-nav donation-gallery-next"
                                aria-label="Next image"
                                onClick={() => setGalleryIndex((i) => (i + 1) % gallery.length)}
                              >
                                ›
                              </button>
                              <div className="donation-gallery-dots">
                                {gallery.map((_, i) => (
                                  <button
                                    key={i}
                                    type="button"
                                    className={i === galleryIndex ? "is-active" : ""}
                                    aria-label={`Image ${i + 1}`}
                                    onClick={() => setGalleryIndex(i)}
                                  />
                                ))}
                              </div>
                            </>
                          ) : null}
                        </div>
                      </div>
                    ) : (
                      <div className="donation-campaign-gallery donation-gallery-empty">
                        <ImageIcon size={28} className="opacity-40" aria-hidden />
                        <span>No photos for this campaign yet.</span>
                      </div>
                    )}

                    {htmlDescription ? (
                      <div
                        className="donation-campaign-prose"
                        dangerouslySetInnerHTML={{ __html: htmlDescription }}
                      />
                    ) : (
                      <div className="donation-campaign-prose">
                        <p>{plainFallback || "No detailed description yet."}</p>
                      </div>
                    )}

                    <ul className="donation-campaign-meta">
                      {selectedCampaign.fundraising_end_at ? (
                        <li>
                          <Calendar size={14} className="inline mr-1 opacity-70" aria-hidden />
                          Accepting donations through{" "}
                          <strong>
                            {new Date(
                              selectedCampaign.fundraising_end_at as string
                            ).toLocaleDateString(undefined, {
                              dateStyle: "medium",
                            })}
                          </strong>
                        </li>
                      ) : null}
                      {selectedCampaign.recurring_commitment_months ? (
                        <li>
                          Recurring gifts automatically end after{" "}
                          <strong>{String(selectedCampaign.recurring_commitment_months)}</strong> months
                          (per campaign rules).
                        </li>
                      ) : null}
                    </ul>

                    <div className="step-actions">
                      <button
                        type="button"
                        className="btn-donation-next"
                        onClick={goNextFromDetail}
                        disabled={ended}
                      >
                        Continue to your details <ChevronRight size={18} />
                      </button>
                    </div>
                  </motion.div>
                )}

                {phase === "gift" && (
                  <motion.div
                    className="form-step"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    key="gift"
                  >
                    <h2 className="step-title">
                      Your <span>Gift</span>
                    </h2>
                    <p className="step-description">
                      Supporting: <strong>{String(selectedCampaign?.name || "General Donation")}</strong>
                    </p>

                    {(freqChoices.some((c) => c.id === "one_time") ||
                      freqChoices.some((c) => c.id === "month")) && (
                      <div className="donation-freq-toggle" role="tablist" aria-label="Donation frequency">
                        {freqChoices
                          .filter((c) => c.id === "one_time" || c.id === "month")
                          .map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              role="tab"
                              aria-selected={frequencyId === c.id}
                              className={`donation-freq-toggle__btn ${frequencyId === c.id ? "is-active" : ""}`}
                              onClick={() => {
                                setFrequencyId(c.id);
                                setError(null);
                              }}
                            >
                              {c.label}
                            </button>
                          ))}
                      </div>
                    )}

                    {freqChoices.filter((c) => c.id !== "one_time" && c.id !== "month").length > 0 ? (
                      <div className="donation-frequency-block">
                        <span className="donation-frequency-heading">Other frequencies</span>
                        <div className="donation-frequency-chips">
                          {freqChoices
                            .filter((c) => c.id !== "one_time" && c.id !== "month")
                            .map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                className={`donation-frequency-chip ${frequencyId === c.id ? "is-active" : ""}`}
                                onClick={() => {
                                  setFrequencyId(c.id);
                                  setError(null);
                                }}
                              >
                                {c.label}
                              </button>
                            ))}
                        </div>
                      </div>
                    ) : null}

                    {selectedFrequency.kind !== "one_time" ? (
                      <p className="secure-note" style={{ marginTop: 0, marginBottom: "1rem" }}>
                        Monthly and other recurring gifts are charged securely by card (Stripe). You can pause or
                        cancel later — our team manages this in the dashboard.
                      </p>
                    ) : null}

                    <div className="amount-selection">
                      <div className="presets-grid">
                        {(Array.isArray(selectedCampaign?.preset_amounts)
                          ? (selectedCampaign.preset_amounts as number[])
                          : [5000, 10000, 25000, 50000]
                        ).map((p: number) => (
                          <button
                            key={p}
                            type="button"
                            className={`preset-btn ${amount === p.toString() ? "selected" : ""}`}
                            onClick={() => {
                              setAmount(p.toString());
                              setError(null);
                            }}
                          >
                            {p.toLocaleString()} <span className="currency">RWF</span>
                          </button>
                        ))}
                      </div>

                      <div className="custom-amount-input">
                        <span className="input-prefix">RWF</span>
                        <input
                          type="number"
                          placeholder="Other amount"
                          value={amount}
                          onChange={(e) => {
                            setAmount(e.target.value);
                            setError(null);
                          }}
                          min={1000}
                          disabled={submitting}
                        />
                      </div>
                    </div>

                    {error ? <div className="donation-error-msg">{error}</div> : null}

                    <div className="step-actions">
                      <button
                        type="button"
                        className="btn-donation-next"
                        onClick={goNextFromGift}
                        disabled={!amount || ended}
                      >
                        Next <ChevronRight size={18} className="ml-2" />
                      </button>
                    </div>
                  </motion.div>
                )}

                {phase === "details" && (
                  <motion.div
                    className="form-step"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    key="details"
                  >
                    <h2 className="step-title">
                      Your <span>Details</span>
                    </h2>
                    <p className="step-description">
                      {parseInt(amount || "0", 10).toLocaleString()} RWF ·{" "}
                      {freqChoices.find((c) => c.id === frequencyId)?.label || "One-time"} ·{" "}
                      {String(selectedCampaign?.name || "General Donation")}
                    </p>

                    <div className="donor-type-tabs" role="tablist" aria-label="Donor type">
                      <button
                        type="button"
                        className={`donor-type-tab ${donorType === "individual" ? "is-active" : ""}`}
                        onClick={() => {
                          setDonorType("individual");
                          setError(null);
                        }}
                        role="tab"
                        aria-selected={donorType === "individual"}
                      >
                        Individual
                      </button>
                      <button
                        type="button"
                        className={`donor-type-tab ${donorType === "organization" ? "is-active" : ""}`}
                        onClick={() => {
                          setDonorType("organization");
                          setError(null);
                        }}
                        role="tab"
                        aria-selected={donorType === "organization"}
                      >
                        Organisation
                      </button>
                    </div>

                    <div className="donation-donor-fields">
                      {donorType === "organization" ? (
                        <>
                          <label className="donation-field-label">
                            Organization name <span className="text-red-600">*</span>
                            <input
                              className="donation-field-input"
                              value={organizationName}
                              onChange={(e) => setOrganizationName(e.target.value)}
                              placeholder="Organization name"
                              autoComplete="organization"
                              disabled={submitting}
                            />
                          </label>
                          <label className="donation-field-label">
                            Contact person <span className="text-red-600">*</span>
                            <input
                              className="donation-field-input"
                              value={contactPerson}
                              onChange={(e) => setContactPerson(e.target.value)}
                              placeholder="Contact person"
                              autoComplete="name"
                              disabled={submitting}
                            />
                          </label>
                        </>
                      ) : (
                        <label className="donation-field-label">
                          Full name <span className="text-red-600">*</span>
                          <input
                            className="donation-field-input"
                            value={donorName}
                            onChange={(e) => setDonorName(e.target.value)}
                            placeholder="Your name"
                            autoComplete="name"
                            disabled={submitting}
                          />
                        </label>
                      )}

                      <label className="donation-field-label">
                        Email <span className="text-red-600">*</span>
                        <input
                          type="email"
                          className="donation-field-input"
                          value={donorEmail}
                          onChange={(e) => setDonorEmail(e.target.value)}
                          placeholder="you@example.com"
                          autoComplete="email"
                          disabled={submitting}
                        />
                      </label>
                      <label className="donation-field-label">
                        Phone number
                        <input
                          className="donation-field-input"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+250..."
                          autoComplete="tel"
                          disabled={submitting}
                        />
                      </label>
                      <label className="donation-field-label">
                        Address
                        <input
                          className="donation-field-input"
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          placeholder="Type your address"
                          autoComplete="street-address"
                          disabled={submitting}
                        />
                      </label>
                      <label className="donation-field-label">
                        Message <span className="text-stone-400 font-normal">(optional)</span>
                        <textarea
                          className="donation-field-textarea"
                          value={donorMessage}
                          onChange={(e) => setDonorMessage(e.target.value)}
                          placeholder="A note for our team (optional)"
                          rows={3}
                          maxLength={2000}
                          disabled={submitting}
                        />
                      </label>
                    </div>

                    <div className="donation-policy-block">
                      <label className="donation-policy-item">
                        <input
                          type="checkbox"
                          checked={acceptedPrivacy}
                          onChange={(e) => {
                            setAcceptedPrivacy(e.target.checked);
                            setError(null);
                          }}
                        />
                        <span className="donation-policy-item__copy">
                          <strong>Privacy Policy *</strong>
                          I have read and agreed to the{" "}
                          <a href="/privacy-policy" target="_blank" rel="noopener noreferrer">
                            Privacy Policy
                          </a>
                          .
                        </span>
                      </label>
                      <label className="donation-policy-item">
                        <input
                          type="checkbox"
                          checked={acceptedTerms}
                          onChange={(e) => {
                            setAcceptedTerms(e.target.checked);
                            setError(null);
                          }}
                        />
                        <span className="donation-policy-item__copy">
                          <strong>Terms and Conditions *</strong>
                          I have read and agreed to the{" "}
                          <a href="/terms" target="_blank" rel="noopener noreferrer">
                            Terms &amp; Conditions
                          </a>
                          .
                        </span>
                      </label>
                    </div>

                    {error ? <div className="donation-error-msg">{error}</div> : null}

                    <div className="step-actions">
                      <button
                        type="button"
                        className="btn-donation-next"
                        onClick={goNextFromDetails}
                      >
                        Next <ChevronRight size={18} className="ml-2" />
                      </button>
                    </div>
                  </motion.div>
                )}

                {phase === "pay" && (
                  <motion.div
                    className="form-step"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    key="pay"
                  >
                    <h2 className="step-title">
                      Payment <span>Method</span>
                    </h2>
                    <p className="step-description">
                      {parseInt(amount || "0", 10).toLocaleString()} RWF ·{" "}
                      {freqChoices.find((c) => c.id === frequencyId)?.label || "One-time"}
                    </p>

                    <div className="donation-payment-method-block">
                      <div className="donation-payment-method-block__header">
                        <span className="donation-frequency-heading donation-payment-method-block__title">
                          Choose how to give
                        </span>
                        {!allowOfflinePayment ? (
                          <p className="donation-recurring-stripe-note">
                            Recurring gifts use card (Stripe) today. Other methods are listed below and coming soon for
                            monthly giving.
                          </p>
                        ) : (
                          <p className="donation-recurring-stripe-note">
                            Card checkout is available now. Bank transfer and mobile money can be used for one-time
                            pledges.
                          </p>
                        )}
                      </div>
                      <div className="donation-pay-methods">
                        {PAY_METHOD_ORDER.map((id) => {
                          const Icon = PAY_METHOD_ICONS[id];
                          const offlineLocked = !allowOfflinePayment && id !== "stripe";
                          const active = !offlineLocked && isPaymentTileActive(id);
                          const methodClass = `donation-pay-method-tile--${id.replace(/_/g, "-")}`;
                          return (
                            <button
                              key={id}
                              type="button"
                              className={`donation-pay-method-tile ${methodClass} ${active ? "is-active" : ""}${
                                offlineLocked ? " is-coming-soon" : ""
                              }${id === "stripe" ? " is-available-now" : ""}`}
                              onClick={() => {
                                if (offlineLocked || submitting) return;
                                setPaymentMethod(id);
                                setError(null);
                              }}
                              disabled={submitting || offlineLocked}
                              aria-pressed={active}
                              aria-disabled={offlineLocked}
                              title={
                                offlineLocked
                                  ? "Coming soon for recurring donations"
                                  : undefined
                              }
                            >
                              <span className="donation-pay-method-tile__check" aria-hidden>
                                {active ? <Check strokeWidth={3} size={11} /> : null}
                              </span>
                              <span
                                className={`donation-pay-method-tile__icon-ring donation-pay-method-tile__icon-ring--${id.replace(/_/g, "-")}`}
                              >
                                <Icon
                                  className="donation-pay-method-tile__icon"
                                  size={22}
                                  strokeWidth={2}
                                  aria-hidden
                                />
                              </span>
                              <span className="donation-pay-method-tile__text">
                                <span className="donation-pay-method-tile__label">
                                  {PAYMENT_METHOD_LABELS[id]}
                                  {id === "stripe" ? (
                                    <span className="donation-pay-method-tile__badge donation-pay-method-tile__badge--live">
                                      Available now
                                    </span>
                                  ) : null}
                                  {offlineLocked ? (
                                    <span className="donation-pay-method-tile__badge donation-pay-method-tile__badge--soon">
                                      Coming soon
                                    </span>
                                  ) : null}
                                </span>
                                <span className="donation-pay-method-tile__hint">
                                  {offlineLocked
                                    ? "Will be available for monthly gifts soon"
                                    : PAYMENT_METHOD_HINTS[id]}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {allowOfflinePayment && paymentMethod === "bank_transfer" ? (
                        <div className="donation-offline-instructions">
                          <p>
                            <strong>{bankInfo.bankName}</strong>
                          </p>
                          <p>
                            Account name: <strong>{bankInfo.accountName}</strong>
                            <br />
                            Account number: <strong>{bankInfo.accountNumber}</strong>
                          </p>
                          {bankInfo.branch ? (
                            <p>
                              Branch: <strong>{bankInfo.branch}</strong>
                            </p>
                          ) : null}
                          {bankInfo.swift ? (
                            <p>
                              SWIFT: <strong>{bankInfo.swift}</strong>
                            </p>
                          ) : null}
                          <p className="donation-offline-refhint">{bankInfo.referenceHint}</p>
                        </div>
                      ) : null}

                      {allowOfflinePayment && paymentMethod === "mtn_momo" ? (
                        <div className="donation-offline-instructions">
                          <p>{mtnText}</p>
                        </div>
                      ) : null}

                      {allowOfflinePayment && paymentMethod === "airtel_money" ? (
                        <div className="donation-offline-instructions">
                          <p>{airtelText}</p>
                        </div>
                      ) : null}
                    </div>

                    {error ? <div className="donation-error-msg">{error}</div> : null}

                    <div className="step-actions">
                      <button
                        type="button"
                        className="btn-donation-pay"
                        onClick={() => void handlePayment()}
                        disabled={submitting || !amount || ended}
                      >
                        {submitting ? (
                          <Loader2 className="animate-spin" size={18} />
                        ) : paymentMethod === "stripe" || !allowOfflinePayment ? (
                          <>
                            Continue to secure checkout <CreditCard size={18} className="ml-2" />
                          </>
                        ) : (
                          <>
                            Submit pledge and continue <ChevronRight size={18} className="ml-2" />
                          </>
                        )}
                      </button>
                    </div>

                    {paymentMethod === "stripe" || !allowOfflinePayment ? (
                      <p className="secure-note">
                        <i className="fa-solid fa-lock" aria-hidden /> Secured by Stripe. Card details are entered on
                        the next step.
                      </p>
                    ) : (
                      <p className="secure-note donation-offline-footnote">
                        Your pledge is saved as pending until we confirm your transfer or mobile money payment.
                      </p>
                    )}
                  </motion.div>
                )}

                {phase === "reach" && !giving.online_payments_enabled && (
                  <motion.div
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    key="reach"
                  >
                    <DonationReachOut
                      settings={giving}
                      causeName={String(selectedCampaign?.name || "Donation")}
                      donatePath={selectedCampaign?.id ? "project" : "general"}
                      communityCampaignId={
                        selectedCampaign?.id ? String(selectedCampaign.id) : null
                      }
                      detailsHref={
                        typeof selectedCampaign?.slug === "string" && selectedCampaign.slug
                          ? `/campaigns/${selectedCampaign.slug}`
                          : null
                      }
                      onDone={onClose}
                    />
                  </motion.div>
                )}
                </div>
              </div>
              
              {/* Floating scroll indicator (bottom right) */}
              <AnimatePresence>
                {phase !== "pick" && (
                  <motion.button 
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    type="button" 
                    className="absolute bottom-6 right-6 z-[45] flex h-12 w-12 items-center justify-center rounded-full bg-black text-white shadow-[0_4px_12px_rgba(0,0,0,0.3)] transition-transform hover:scale-110"
                    onClick={() => {
                      if (formAreaRef.current) {
                        if (isScrolledToBottom) {
                          formAreaRef.current.scrollTo({ top: 0, behavior: 'smooth' });
                        } else {
                          formAreaRef.current.scrollTo({ top: formAreaRef.current.scrollHeight, behavior: 'smooth' });
                        }
                      }
                    }}
                    aria-label={isScrolledToBottom ? "Scroll to top" : "Scroll to bottom"}
                  >
                    {isScrolledToBottom ? (
                      <ChevronUp size={24} className="animate-bounce" />
                    ) : (
                      <ChevronDown size={24} className="animate-bounce" />
                    )}
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Confirmation Modal */}
          <AnimatePresence>
            {showCloseConfirm && (
              <motion.div
                className="donation-cancel-overlay"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                onClick={() => setShowCloseConfirm(false)}
                role="presentation"
              >
                <motion.div
                  className="donation-cancel-dialog"
                  role="alertdialog"
                  aria-modal="true"
                  aria-labelledby="donation-cancel-title"
                  aria-describedby="donation-cancel-desc"
                  initial={{ opacity: 0, y: 12, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.98 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    className="donation-cancel-close"
                    onClick={() => setShowCloseConfirm(false)}
                    aria-label="Dismiss"
                  >
                    <X size={18} strokeWidth={2.25} aria-hidden />
                  </button>

                  <div className="donation-cancel-icon" aria-hidden>
                    <Heart size={22} strokeWidth={2} />
                  </div>

                  <h2 id="donation-cancel-title" className="donation-cancel-title">
                    Cancel donation?
                  </h2>
                  <p id="donation-cancel-desc" className="donation-cancel-copy">
                    Leave the donation flow? You can reopen it any time from Donate or a campaign page.
                  </p>

                  <div className="donation-cancel-actions">
                    <button
                      type="button"
                      className="donation-cancel-btn donation-cancel-btn--keep"
                      onClick={() => setShowCloseConfirm(false)}
                    >
                      Continue giving
                    </button>
                    <button
                      type="button"
                      className="donation-cancel-btn donation-cancel-btn--leave"
                      onClick={() => {
                        setShowCloseConfirm(false);
                        onClose();
                      }}
                    >
                      Yes, cancel
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
