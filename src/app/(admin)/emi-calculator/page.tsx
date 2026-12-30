"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  Stethoscope,
  Briefcase,
  UserCheck,
  Landmark,
  Calculator,
  BadgeCheck,
  Scissors,
  Clock,
  Copy,
  Check,
  ChevronDown,
  ChevronRight,
  Info,
  ShieldCheck,
  ArrowRight,
} from "lucide-react";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

type CalculatorTab = "EMI" | "ELIGIBILITY" | "PREPAYMENT" | "FLEXI_DAYWISE";
type LoanProductKey = "DOCTOR" | "CA" | "PL" | "OD";
type LoanVariant = "TERM" | "FLEXI_TERM" | "FLEXI_HYBRID";
type TenureUnit = "MONTHS" | "YEARS";
type CityTier = "METRO" | "TIER1" | "TIER2";
type DoctorDegree = "MBBS_BDS" | "MD_MS" | "DM_MCH";

interface ProductPreset {
  key: LoanProductKey;
  label: string;
  badge: string;
  shortDesc: string;
  icon: React.ElementType;
  defaultAmount: number;
  minAmount: number;
  maxAmount: number;
  stepAmount: number;
  quickAmounts: number[];
  defaultRate: number;
  minRate: number;
  maxRate: number;
  defaultMonths: number;
  minMonths: number;
  maxMonths: number;
  defaultVariant: LoanVariant;
}

const PRODUCT_PRESETS: Record<LoanProductKey, ProductPreset> = {
  DOCTOR: {
    key: "DOCTOR",
    label: "Doctor Loan",
    badge: "Up to ₹80L",
    shortDesc: "MBBS / BDS / MD / MS",
    icon: Stethoscope,
    defaultAmount: 1500000,
    minAmount: 200000,
    maxAmount: 8000000,
    stepAmount: 50000,
    quickAmounts: [500000, 1000000, 1500000, 2500000, 5000000],
    defaultRate: 12.5,
    minRate: 10,
    maxRate: 20,
    defaultMonths: 60,
    minMonths: 12,
    maxMonths: 96,
    defaultVariant: "TERM",
  },
  CA: {
    key: "CA",
    label: "CA Loan",
    badge: "Up to ₹75L",
    shortDesc: "Practicing CA / CS / ICWA",
    icon: Briefcase,
    defaultAmount: 1200000,
    minAmount: 200000,
    maxAmount: 7500000,
    stepAmount: 50000,
    quickAmounts: [500000, 1000000, 1500000, 2500000, 5000000],
    defaultRate: 13.0,
    minRate: 10.5,
    maxRate: 20,
    defaultMonths: 60,
    minMonths: 12,
    maxMonths: 96,
    defaultVariant: "TERM",
  },
  PL: {
    key: "PL",
    label: "Personal Loan",
    badge: "Up to ₹40L",
    shortDesc: "Salaried & Self-Employed",
    icon: UserCheck,
    defaultAmount: 500000,
    minAmount: 50000,
    maxAmount: 4000000,
    stepAmount: 25000,
    quickAmounts: [200000, 500000, 1000000, 1500000, 2500000],
    defaultRate: 13.5,
    minRate: 10.5,
    maxRate: 26,
    defaultMonths: 48,
    minMonths: 12,
    maxMonths: 84,
    defaultVariant: "TERM",
  },
  OD: {
    key: "OD",
    label: "Flexi / OD Loan",
    badge: "Up to ₹1Cr",
    shortDesc: "Flexi Term & Hybrid OD",
    icon: Landmark,
    defaultAmount: 2000000,
    minAmount: 200000,
    maxAmount: 10000000,
    stepAmount: 50000,
    quickAmounts: [500000, 1000000, 2000000, 3500000, 5000000],
    defaultRate: 13.5,
    minRate: 10.5,
    maxRate: 22,
    defaultMonths: 60,
    minMonths: 12,
    maxMonths: 96,
    defaultVariant: "FLEXI_HYBRID",
  },
};

const VARIANT_META: Record<LoanVariant, { label: string; description: string }> = {
  TERM: {
    label: "Term Loan",
    description:
      "Fixed monthly EMI consisting of both principal and interest from Month 1.",
  },
  FLEXI_TERM: {
    label: "Flexi Term (Drop-line)",
    description:
      "Approved limit drops monthly; interest applies only on the utilized amount + mandatory drop excess.",
  },
  FLEXI_HYBRID: {
    label: "Flexi Hybrid Loan",
    description:
      "Pay interest-only EMIs on the utilized balance during the initial tenure, followed by P+I EMIs.",
  },
};

const CALCULATOR_TABS: Array<{
  id: CalculatorTab;
  label: string;
  sublabel: string;
  icon: React.ElementType;
}> = [
  {
    id: "EMI",
    label: "EMI Calculator",
    sublabel: "Term, Flexi Term & Hybrid",
    icon: Calculator,
  },
  {
    id: "ELIGIBILITY",
    label: "Eligibility Calculator",
    sublabel: "Doctor, CA & Personal Loan",
    icon: BadgeCheck,
  },
  {
    id: "PREPAYMENT",
    label: "Part-Prepayment Calculator",
    sublabel: "Reduce Tenure or EMI",
    icon: Scissors,
  },
  {
    id: "FLEXI_DAYWISE",
    label: "Flexi Day-Wise Calculator",
    sublabel: "Daily Interest on Usage",
    icon: Clock,
  },
];

interface ScheduleRow {
  month: number;
  openingBalance: number;
  emi: number;
  principalPaid: number;
  interestPaid: number;
  closingBalance: number;
  odLimit?: number;
}

interface YearlyRow {
  year: number;
  openingBalance: number;
  principalPaid: number;
  interestPaid: number;
  totalPaid: number;
  closingBalance: number;
  months: ScheduleRow[];
}

const formatINR = (val: number): string => {
  if (!Number.isFinite(val)) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Math.round(val));
};

const formatCompactINR = (val: number): string => {
  if (val >= 10000000) {
    const cr = val / 10000000;
    return `₹${Number.isInteger(cr) ? cr : cr.toFixed(1)} Cr`;
  }
  if (val >= 100000) {
    const l = val / 100000;
    return `₹${Number.isInteger(l) ? l : l.toFixed(1)} L`;
  }
  return `₹${Math.round(val / 1000)}K`;
};

function calcStandardEmi(
  principal: number,
  monthlyRate: number,
  months: number,
): number {
  if (principal <= 0 || months <= 0) return 0;
  if (monthlyRate <= 0) return principal / months;
  const pow = Math.pow(1 + monthlyRate, months);
  return (principal * monthlyRate * pow) / (pow - 1);
}

function sliderBackground(val: number, min: number, max: number): string {
  if (max <= min) return "#E2E8F0";
  const pct = Math.min(100, Math.max(0, ((val - min) / (max - min)) * 100));
  return `linear-gradient(to right, #FF6700 0%, #FF6700 ${pct}%, #E2E8F0 ${pct}%, #E2E8F0 100%)`;
}

export default function LoanCalculatorsPage() {
  const [activeCalc, setActiveCalc] = useState<CalculatorTab>("EMI");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // =========================================================
  // 1. EMI CALCULATOR STATE
  // =========================================================
  const [product, setProduct] = useState<LoanProductKey>("DOCTOR");
  const [variant, setVariant] = useState<LoanVariant>("TERM");
  const [loanAmount, setLoanAmount] = useState<number>(
    PRODUCT_PRESETS.DOCTOR.defaultAmount,
  );
  const [utilizedPct, setUtilizedPct] = useState<number>(70);
  const [rate, setRate] = useState<number>(PRODUCT_PRESETS.DOCTOR.defaultRate);
  const [tenureMonths, setTenureMonths] = useState<number>(
    PRODUCT_PRESETS.DOCTOR.defaultMonths,
  );
  const [tenureUnit, setTenureUnit] = useState<TenureUnit>("MONTHS");
  const [hybridIoMonths, setHybridIoMonths] = useState<number>(24);
  const [showSchedule, setShowSchedule] = useState<boolean>(true);
  const [scheduleView, setScheduleView] = useState<"yearly" | "monthly">(
    "yearly",
  );
  const [expandedYears, setExpandedYears] = useState<Record<number, boolean>>({
    1: true,
  });

  // =========================================================
  // 2. ELIGIBILITY CALCULATOR STATE (Doctor / CA / Personal)
  // =========================================================
  const [eligProduct, setEligProduct] = useState<"DOCTOR" | "CA" | "PL">("DOCTOR");
  const [eligCityTier, setEligCityTier] = useState<CityTier>("METRO");
  const [eligDoctorDegree, setEligDoctorDegree] =
    useState<DoctorDegree>("MD_MS");
  const [eligVintageYears, setEligVintageYears] = useState<number>(5);
  const [eligMonthlyIncome, setEligMonthlyIncome] = useState<number>(200000);
  const [eligExistingEmis, setEligExistingEmis] = useState<number>(20000);
  const [eligRate, setEligRate] = useState<number>(12.5);
  const [eligTenureMonths, setEligTenureMonths] = useState<number>(60);

  // =========================================================
  // 3. PART-PREPAYMENT CALCULATOR STATE
  // =========================================================
  const [prepayOutstanding, setPrepayOutstanding] = useState<number>(1200000);
  const [prepayRate, setPrepayRate] = useState<number>(12.5);
  const [prepayMonthsLeft, setPrepayMonthsLeft] = useState<number>(48);
  const [prepayAmount, setPrepayAmount] = useState<number>(250000);
  const [prepayGoal, setPrepayGoal] = useState<"REDUCE_TENURE" | "REDUCE_EMI">(
    "REDUCE_TENURE",
  );

  // =========================================================
  // 4. FLEXI DAY-WISE INTEREST CALCULATOR STATE
  // =========================================================
  const [flexiLimit, setFlexiLimit] = useState<number>(2000000);
  const [flexiWithdrawn, setFlexiWithdrawn] = useState<number>(1200000);
  const [flexiRate, setFlexiRate] = useState<number>(13.5);
  const [flexiCycleDays, setFlexiCycleDays] = useState<number>(30);
  const [flexiPartPayDay, setFlexiPartPayDay] = useState<number>(15);
  const [flexiPartPayAmt, setFlexiPartPayAmt] = useState<number>(400000);

  const activePreset = PRODUCT_PRESETS[product];

  const handleSelectProduct = (key: LoanProductKey) => {
    const preset = PRODUCT_PRESETS[key];
    setProduct(key);
    setVariant(preset.defaultVariant);
    setLoanAmount(preset.defaultAmount);
    setRate(preset.defaultRate);
    setTenureMonths(preset.defaultMonths);
    setUtilizedPct(key === "OD" ? 70 : 100);
    setHybridIoMonths(Math.min(24, Math.floor(preset.defaultMonths / 2)));
  };

  const copyQuote = (key: string, text: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    }
  };

  // =========================================================
  // EMI COMPUTATION
  // =========================================================
  const utilizedPrincipal = useMemo(() => {
    if (variant === "TERM") return loanAmount;
    return Math.round((loanAmount * utilizedPct) / 100);
  }, [loanAmount, utilizedPct, variant]);

  const emiResult = useMemo(() => {
    const p = Math.max(0, utilizedPrincipal);
    const n = Math.max(1, tenureMonths);
    const r = Math.max(0, rate) / 100 / 12;

    const schedule: ScheduleRow[] = [];
    let totalInterest = 0;
    let totalPrincipalPaid = 0;
    let primaryEmi = 0;
    let secondaryEmi = 0;
    const effectiveIoMonths = Math.min(Math.max(6, hybridIoMonths), Math.max(6, n - 6));

    if (variant === "TERM") {
      primaryEmi = calcStandardEmi(p, r, n);
      let balance = p;
      for (let m = 1; m <= n; m++) {
        const opening = balance;
        const interest = opening * r;
        const prin = Math.min(opening, Math.max(0, primaryEmi - interest));
        balance = Math.max(0, opening - prin);
        totalInterest += interest;
        totalPrincipalPaid += prin;
        schedule.push({
          month: m,
          openingBalance: opening,
          emi: prin + interest,
          principalPaid: prin,
          interestPaid: interest,
          closingBalance: balance,
        });
      }
    } else if (variant === "FLEXI_HYBRID") {
      const repayMonths = Math.max(1, n - effectiveIoMonths);
      primaryEmi = p * r;
      secondaryEmi = calcStandardEmi(p, r, repayMonths);
      let balance = p;
      for (let m = 1; m <= n; m++) {
        const opening = balance;
        if (m <= effectiveIoMonths) {
          const interest = opening * r;
          totalInterest += interest;
          schedule.push({
            month: m,
            openingBalance: opening,
            emi: interest,
            principalPaid: 0,
            interestPaid: interest,
            closingBalance: opening,
          });
        } else {
          const interest = opening * r;
          const prin = Math.min(opening, Math.max(0, secondaryEmi - interest));
          balance = Math.max(0, opening - prin);
          totalInterest += interest;
          totalPrincipalPaid += prin;
          schedule.push({
            month: m,
            openingBalance: opening,
            emi: prin + interest,
            principalPaid: prin,
            interestPaid: interest,
            closingBalance: balance,
          });
        }
      }
    } else {
      const limitDropPerMonth = loanAmount / n;
      let balance = p;
      for (let m = 1; m <= n; m++) {
        const opening = balance;
        const currentLimit = Math.max(0, loanAmount - limitDropPerMonth * m);
        const interest = opening * r;
        const mandatoryDrop = Math.max(0, opening - currentLimit);
        balance = Math.max(0, opening - mandatoryDrop);
        const emi = interest + mandatoryDrop;
        if (m === 1) primaryEmi = emi;
        if (m === n) secondaryEmi = emi;
        totalInterest += interest;
        totalPrincipalPaid += mandatoryDrop;
        schedule.push({
          month: m,
          openingBalance: opening,
          emi,
          principalPaid: mandatoryDrop,
          interestPaid: interest,
          closingBalance: balance,
          odLimit: currentLimit,
        });
      }
    }

    const totalPayable = totalPrincipalPaid + totalInterest;
    const avgMonthlyOutgo = totalPayable / n;
    const standardTermEmi = calcStandardEmi(p, r, n);

    const yearly: YearlyRow[] = [];
    for (let i = 0; i < schedule.length; i += 12) {
      const slice = schedule.slice(i, i + 12);
      yearly.push({
        year: Math.floor(i / 12) + 1,
        openingBalance: slice[0]?.openingBalance ?? 0,
        principalPaid: slice.reduce((s, x) => s + x.principalPaid, 0),
        interestPaid: slice.reduce((s, x) => s + x.interestPaid, 0),
        totalPaid: slice.reduce((s, x) => s + x.emi, 0),
        closingBalance: slice[slice.length - 1]?.closingBalance ?? 0,
        months: slice,
      });
    }

    return {
      primaryEmi,
      secondaryEmi,
      avgMonthlyOutgo,
      standardTermEmi,
      totalPrincipalPaid,
      totalInterest,
      totalPayable,
      effectiveIoMonths,
      schedule,
      yearly,
    };
  }, [
    utilizedPrincipal,
    loanAmount,
    rate,
    tenureMonths,
    variant,
    hybridIoMonths,
  ]);

  const emiChartOptions: ApexCharts.ApexOptions = useMemo(
    () => ({
      chart: { type: "donut", fontFamily: "inherit" },
      labels: ["Principal Amount", "Total Interest Payable"],
      colors: ["#002953", "#FF6700"],
      stroke: { width: 2, colors: ["#ffffff"] },
      dataLabels: { enabled: false },
      plotOptions: {
        pie: {
          donut: {
            size: "73%",
            labels: {
              show: true,
              name: { show: true, fontSize: "11px", color: "#64748B" },
              value: {
                show: true,
                fontSize: "16px",
                fontWeight: 700,
                color: "#002953",
                formatter: (val: string) => formatINR(Number(val)),
              },
              total: {
                show: true,
                label: "Total Payment",
                color: "#64748B",
                fontSize: "11px",
                formatter: () => formatINR(emiResult.totalPayable),
              },
            },
          },
        },
      },
      legend: { show: false },
    }),
    [emiResult.totalPayable],
  );

  // =========================================================
  // ELIGIBILITY COMPUTATION
  // =========================================================
  const eligibilityResult = useMemo(() => {
    const income = Math.max(0, eligMonthlyIncome);
    const existing = Math.max(0, eligExistingEmis);
    const r = Math.max(0, eligRate) / 100 / 12;
    const n = Math.max(12, eligTenureMonths);

    let foirPct =
      income < 50000
        ? 0.5
        : income < 100000
          ? 0.55
          : income < 250000
            ? 0.6
            : 0.65;
    if (eligProduct === "DOCTOR" || eligProduct === "CA") {
      foirPct = Math.min(0.7, foirPct + 0.05);
    }

    const cityFactor =
      eligCityTier === "METRO" ? 1 : eligCityTier === "TIER1" ? 0.95 : 0.85;

    let maxProductCap = 4000000;
    if (eligProduct === "DOCTOR") {
      if (eligDoctorDegree === "DM_MCH") maxProductCap = 8000000;
      else if (eligDoctorDegree === "MD_MS")
        maxProductCap = eligVintageYears >= 3 ? 7500000 : 5500000;
      else maxProductCap = eligVintageYears >= 3 ? 6000000 : 4000000;
    } else if (eligProduct === "CA") {
      maxProductCap =
        eligVintageYears >= 5
          ? 7500000
          : eligVintageYears >= 3
            ? 5500000
            : 3500000;
    }

    const maxPermissibleEmi = income * foirPct * cityFactor;
    const availableEmi = Math.max(0, maxPermissibleEmi - existing);
    const rawEligible =
      r > 0
        ? availableEmi * ((1 - Math.pow(1 + r, -n)) / r)
        : availableEmi * n;

    const eligibleAmount = Math.min(
      maxProductCap,
      Math.max(0, Math.floor(rawEligible / 10000) * 10000),
    );
    const estimatedEmi = calcStandardEmi(eligibleAmount, r, n);
    const foirUsedPct =
      income > 0 ? Math.min(100, Math.round((existing / income) * 100)) : 0;

    return {
      eligibleAmount,
      availableEmi,
      estimatedEmi,
      maxProductCap,
      foirAllowedPct: Math.round(foirPct * cityFactor * 100),
      foirUsedPct,
    };
  }, [
    eligProduct,
    eligCityTier,
    eligDoctorDegree,
    eligVintageYears,
    eligMonthlyIncome,
    eligExistingEmis,
    eligRate,
    eligTenureMonths,
  ]);

  // =========================================================
  // PART-PREPAYMENT COMPUTATION
  // =========================================================
  const prepayResult = useMemo(() => {
    const p = Math.max(0, prepayOutstanding);
    const prepay = Math.min(p, Math.max(0, prepayAmount));
    const n = Math.max(1, prepayMonthsLeft);
    const r = Math.max(0, prepayRate) / 100 / 12;

    const currentEmi = calcStandardEmi(p, r, n);
    const originalTotalInterest = Math.max(0, currentEmi * n - p);
    const newPrincipal = Math.max(0, p - prepay);

    let newEmi = 0;
    let newMonths = 0;
    let newTotalInterest = 0;

    if (newPrincipal > 0) {
      if (prepayGoal === "REDUCE_EMI") {
        newMonths = n;
        newEmi = calcStandardEmi(newPrincipal, r, n);
        newTotalInterest = Math.max(0, newEmi * n - newPrincipal);
      } else {
        newEmi = currentEmi;
        let bal = newPrincipal;
        const firstMonthInt = bal * r;
        if (currentEmi <= firstMonthInt) {
          newMonths = n;
          newEmi = calcStandardEmi(newPrincipal, r, n);
          newTotalInterest = Math.max(0, newEmi * n - newPrincipal);
        } else {
          for (let m = 1; m <= n + 12 && bal > 1; m++) {
            const interest = bal * r;
            const prin = Math.min(bal, currentEmi - interest);
            bal = Math.max(0, bal - prin);
            newTotalInterest += interest;
            newMonths = m;
          }
        }
      }
    }

    const interestSaved = Math.max(0, originalTotalInterest - newTotalInterest);
    const monthsSaved = Math.max(0, n - newMonths);
    const emiSaved = Math.max(0, currentEmi - newEmi);

    return {
      currentEmi,
      newEmi,
      newPrincipal,
      newMonths,
      monthsSaved,
      emiSaved,
      originalTotalInterest,
      newTotalInterest,
      interestSaved,
    };
  }, [
    prepayOutstanding,
    prepayRate,
    prepayMonthsLeft,
    prepayAmount,
    prepayGoal,
  ]);

  const prepayChartOptions: ApexCharts.ApexOptions = useMemo(
    () => ({
      chart: { type: "donut", fontFamily: "inherit" },
      labels: ["Interest Saved", "Revised Interest Payable"],
      colors: ["#10B981", "#002953"],
      stroke: { width: 2, colors: ["#ffffff"] },
      dataLabels: { enabled: false },
      plotOptions: {
        pie: {
          donut: {
            size: "73%",
            labels: {
              show: true,
              name: { show: true, fontSize: "11px", color: "#64748B" },
              value: {
                show: true,
                fontSize: "15px",
                fontWeight: 700,
                color: "#002953",
                formatter: (val: string) => formatINR(Number(val)),
              },
              total: {
                show: true,
                label: "Interest Saved",
                color: "#059669",
                fontSize: "11px",
                formatter: () => formatINR(prepayResult.interestSaved),
              },
            },
          },
        },
      },
      legend: { show: false },
    }),
    [prepayResult.interestSaved],
  );

  // =========================================================
  // FLEXI DAY-WISE INTEREST COMPUTATION
  // =========================================================
  const flexiDaywiseResult = useMemo(() => {
    const limit = Math.max(0, flexiLimit);
    const withdrawn = Math.min(limit, Math.max(0, flexiWithdrawn));
    const days = Math.max(28, Math.min(31, flexiCycleDays));
    const splitDay = Math.min(Math.max(1, flexiPartPayDay), days - 1);
    const partPay = Math.min(withdrawn, Math.max(0, flexiPartPayAmt));

    const dailyRate = Math.max(0, flexiRate) / 100 / 365;
    const phase1Days = splitDay;
    const phase2Days = Math.max(0, days - splitDay);
    const phase2Balance = Math.max(0, withdrawn - partPay);

    const phase1Interest = withdrawn * dailyRate * phase1Days;
    const phase2Interest = phase2Balance * dailyRate * phase2Days;
    const actualInterest = phase1Interest + phase2Interest;

    const fullLimitInterest = limit * dailyRate * days;
    const withoutPrepayInterest = withdrawn * dailyRate * days;
    const savedVsLimit = Math.max(0, fullLimitInterest - actualInterest);
    const savedByPartPay = Math.max(0, withoutPrepayInterest - actualInterest);

    return {
      phase1Days,
      phase2Days,
      phase2Balance,
      phase1Interest,
      phase2Interest,
      actualInterest,
      fullLimitInterest,
      savedVsLimit,
      savedByPartPay,
    };
  }, [
    flexiLimit,
    flexiWithdrawn,
    flexiRate,
    flexiCycleDays,
    flexiPartPayDay,
    flexiPartPayAmt,
  ]);

  // Tenure conversion helpers for Tab 1
  const tenureDisplayVal =
    tenureUnit === "YEARS"
      ? Number((tenureMonths / 12).toFixed(1))
      : tenureMonths;
  const tenureMinDisplay =
    tenureUnit === "YEARS"
      ? Math.max(1, Math.round(activePreset.minMonths / 12))
      : activePreset.minMonths;
  const tenureMaxDisplay =
    tenureUnit === "YEARS"
      ? Math.round(activePreset.maxMonths / 12)
      : activePreset.maxMonths;

  const principalPct =
    emiResult.totalPayable > 0
      ? Math.round(
          (emiResult.totalPrincipalPaid / emiResult.totalPayable) * 100,
        )
      : 0;
  const interestPct = 100 - principalPct;

  const amountTicks = [
    activePreset.minAmount,
    Math.round(
      activePreset.minAmount +
        (activePreset.maxAmount - activePreset.minAmount) * 0.5,
    ),
    activePreset.maxAmount,
  ];

  const handleUseEligibleInEmi = () => {
    const targetPreset = PRODUCT_PRESETS[eligProduct];
    setProduct(eligProduct);
    setVariant("TERM");
    setLoanAmount(
      Math.min(
        targetPreset.maxAmount,
        Math.max(targetPreset.minAmount, eligibilityResult.eligibleAmount),
      ),
    );
    setRate(eligRate);
    setTenureMonths(eligTenureMonths);
    setUtilizedPct(100);
    setActiveCalc("EMI");
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* F2 Fintech Top Banner + Calculator Suite Tabs */}
      <div className="rounded-2xl bg-[#002953] text-white shadow-lg overflow-hidden">
        <div className="px-6 py-6 sm:px-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#FFB380] mb-2">
              <ShieldCheck size={13} className="text-[#FF6700]" /> F2 Fintech
              Loan &amp; OD Suite
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Financial &amp; Loan Calculators
            </h1>
            <p className="mt-1 text-sm text-slate-200 max-w-2xl">
              EMI Calculator, Eligibility Calculator, Part-Prepayment
              Calculator &amp; Flexi Day-Wise Interest Calculator.
            </p>
          </div>
        </div>

        {/* 4 Calculator Suite Navigation Tabs */}
        <div className="bg-[#001F3F] px-4 sm:px-8 pt-2 grid grid-cols-2 lg:grid-cols-4 gap-2">
          {CALCULATOR_TABS.map((calc) => {
            const Icon = calc.icon;
            const isSelected = activeCalc === calc.id;
            return (
              <button
                key={calc.id}
                type="button"
                onClick={() => setActiveCalc(calc.id)}
                className={`flex items-center gap-2.5 rounded-t-xl px-4 py-3 text-left transition cursor-pointer border-b-4 ${
                  isSelected
                    ? "bg-white text-[#002953] border-[#FF6700]"
                    : "bg-transparent text-slate-200 border-transparent hover:bg-white/10 hover:text-white"
                }`}
              >
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-lg shrink-0 ${
                    isSelected
                      ? "bg-[#FFF3EA] text-[#FF6700]"
                      : "bg-white/10 text-slate-200"
                  }`}
                >
                  <Icon size={17} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-extrabold truncate">
                    {calc.label}
                  </div>
                  <div
                    className={`text-[10px] truncate ${
                      isSelected ? "text-slate-500" : "text-slate-300"
                    }`}
                  >
                    {calc.sublabel}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: EMI CALCULATOR (Term, Flexi Term, Flexi Hybrid)            */}
      {/* ================================================================= */}
      {activeCalc === "EMI" && (
        <div className="space-y-6">
          {/* Product Selector Strip (Doctor / CA / Personal / Flexi OD) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {(Object.values(PRODUCT_PRESETS) as ProductPreset[]).map((p) => {
              const Icon = p.icon;
              const isSelected = product === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => handleSelectProduct(p.key)}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-3.5 text-left transition cursor-pointer ${
                    isSelected
                      ? "border-[#FF6700] bg-[#FFF8F3] shadow-xs"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-lg shrink-0 ${
                        isSelected
                          ? "bg-[#FF6700] text-white"
                          : "bg-slate-100 text-[#002953]"
                      }`}
                    >
                      <Icon size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-extrabold text-[#002953] truncate">
                        {p.label}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {p.shortDesc}
                      </div>
                    </div>
                  </div>
                  <span className="hidden xl:inline-block shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-[#002953]">
                    {p.badge}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Main Unified Calculator Card */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            {/* Variant Strip: Term Loan / Flexi Term / Flexi Hybrid */}
            <div className="border-b border-slate-200 bg-[#F8FAFC] px-6 py-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                {(["TERM", "FLEXI_TERM", "FLEXI_HYBRID"] as LoanVariant[]).map(
                  (v) => {
                    const isSelected = variant === v;
                    return (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setVariant(v)}
                        className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                          isSelected
                            ? "border-[#FF6700] bg-[#FFF4EC] text-[#002953]"
                            : "border-slate-200 bg-white text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            isSelected ? "bg-[#FF6700]" : "bg-slate-300"
                          }`}
                        />
                        {VARIANT_META[v].label}
                      </button>
                    );
                  },
                )}
              </div>

              <div className="flex items-start sm:items-center gap-1.5 text-xs text-slate-600 max-w-xl">
                <Info
                  size={14}
                  className="text-[#FF6700] shrink-0 mt-0.5 sm:mt-0"
                />
                <span>{VARIANT_META[variant].description}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left Sliders */}
              <div className="lg:col-span-7 p-6 sm:p-8 space-y-6 lg:border-r border-slate-200">
                {/* Loan Amount */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="text-sm font-extrabold text-[#002953]">
                      {variant === "TERM"
                        ? "Loan Amount"
                        : "Sanctioned Flexi Limit"}
                    </label>
                    <div className="flex items-center rounded-lg border-2 border-slate-200 focus-within:border-[#FF6700] bg-white px-3 py-1.5 transition">
                      <span className="text-sm font-bold text-slate-500 mr-1.5">
                        ₹
                      </span>
                      <input
                        type="number"
                        min={activePreset.minAmount}
                        max={activePreset.maxAmount}
                        step={10000}
                        value={loanAmount}
                        onChange={(e) =>
                          setLoanAmount(
                            Math.min(
                              activePreset.maxAmount,
                              Math.max(0, Number(e.target.value) || 0),
                            ),
                          )
                        }
                        className="w-32 bg-transparent text-right text-base font-extrabold text-[#002953] outline-none"
                      />
                    </div>
                  </div>

                  <input
                    type="range"
                    min={activePreset.minAmount}
                    max={activePreset.maxAmount}
                    step={activePreset.stepAmount}
                    value={loanAmount}
                    onChange={(e) => setLoanAmount(Number(e.target.value))}
                    style={{
                      background: sliderBackground(
                        loanAmount,
                        activePreset.minAmount,
                        activePreset.maxAmount,
                      ),
                    }}
                    className="w-full h-2 rounded-full appearance-none cursor-pointer accent-[#FF6700]"
                  />

                  <div className="flex justify-between text-[11px] font-semibold text-slate-400">
                    {amountTicks.map((t, i) => (
                      <span key={i}>{formatCompactINR(t)}</span>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {activePreset.quickAmounts.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setLoanAmount(amt)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                          loanAmount === amt
                            ? "bg-[#002953] text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-[#FFF3EA] hover:text-[#FF6700]"
                        }`}
                      >
                        {formatCompactINR(amt)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Utilized % for Flexi Variants */}
                {variant !== "TERM" && (
                  <div className="rounded-xl border border-[#FFD6B8] bg-[#FFF8F2] p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <label className="text-xs sm:text-sm font-extrabold text-[#002953]">
                          Utilized Amount ({utilizedPct}% of Limit)
                        </label>
                        <p className="text-[11px] text-slate-600">
                          Interest charged strictly on utilized funds
                        </p>
                      </div>
                      <span className="rounded-lg bg-white border border-[#FFC094] px-3 py-1 text-sm font-extrabold text-[#FF6700]">
                        {formatINR(utilizedPrincipal)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      step={5}
                      value={utilizedPct}
                      onChange={(e) => setUtilizedPct(Number(e.target.value))}
                      style={{
                        background: sliderBackground(utilizedPct, 10, 100),
                      }}
                      className="w-full h-2 rounded-full appearance-none cursor-pointer accent-[#FF6700]"
                    />
                  </div>
                )}

                {/* Rate of Interest */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="text-sm font-extrabold text-[#002953]">
                      Rate of Interest (p.a.)
                    </label>
                    <div className="flex items-center rounded-lg border-2 border-slate-200 focus-within:border-[#FF6700] bg-white px-3 py-1.5 transition">
                      <input
                        type="number"
                        min={8}
                        max={36}
                        step={0.25}
                        value={rate}
                        onChange={(e) =>
                          setRate(
                            Math.min(
                              36,
                              Math.max(0, Number(e.target.value) || 0),
                            ),
                          )
                        }
                        className="w-20 bg-transparent text-right text-base font-extrabold text-[#002953] outline-none"
                      />
                      <span className="text-sm font-bold text-slate-500 ml-1">
                        %
                      </span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={activePreset.minRate}
                    max={activePreset.maxRate}
                    step={0.25}
                    value={rate}
                    onChange={(e) => setRate(Number(e.target.value))}
                    style={{
                      background: sliderBackground(
                        rate,
                        activePreset.minRate,
                        activePreset.maxRate,
                      ),
                    }}
                    className="w-full h-2 rounded-full appearance-none cursor-pointer accent-[#FF6700]"
                  />
                  <div className="flex justify-between text-[11px] font-semibold text-slate-400">
                    <span>{activePreset.minRate}%</span>
                    <span>{activePreset.maxRate}%</span>
                  </div>
                </div>

                {/* Tenure with Months / Years Toggle */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <label className="text-sm font-extrabold text-[#002953]">
                        Tenure
                      </label>
                      <p className="text-[11px] text-slate-500">
                        {tenureMonths} Months (
                        {(tenureMonths / 12).toFixed(1).replace(/\.0$/, "")}{" "}
                        Years)
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-bold">
                        <button
                          type="button"
                          onClick={() => setTenureUnit("MONTHS")}
                          className={`rounded-md px-2.5 py-1 cursor-pointer transition ${
                            tenureUnit === "MONTHS"
                              ? "bg-[#002953] text-white"
                              : "text-slate-600"
                          }`}
                        >
                          Months
                        </button>
                        <button
                          type="button"
                          onClick={() => setTenureUnit("YEARS")}
                          className={`rounded-md px-2.5 py-1 cursor-pointer transition ${
                            tenureUnit === "YEARS"
                              ? "bg-[#002953] text-white"
                              : "text-slate-600"
                          }`}
                        >
                          Years
                        </button>
                      </div>

                      <div className="flex items-center rounded-lg border-2 border-slate-200 focus-within:border-[#FF6700] bg-white px-3 py-1.5 transition">
                        <input
                          type="number"
                          min={tenureMinDisplay}
                          max={tenureMaxDisplay}
                          step={tenureUnit === "YEARS" ? 0.5 : 6}
                          value={tenureDisplayVal}
                          onChange={(e) => {
                            const raw = Number(e.target.value) || 0;
                            const months =
                              tenureUnit === "YEARS"
                                ? Math.round(raw * 12)
                                : Math.round(raw);
                            setTenureMonths(
                              Math.min(
                                activePreset.maxMonths,
                                Math.max(6, months),
                              ),
                            );
                          }}
                          className="w-14 bg-transparent text-right text-base font-extrabold text-[#002953] outline-none"
                        />
                        <span className="text-xs font-bold text-slate-500 ml-1">
                          {tenureUnit === "YEARS" ? "Yr" : "Mo"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <input
                    type="range"
                    min={activePreset.minMonths}
                    max={activePreset.maxMonths}
                    step={6}
                    value={tenureMonths}
                    onChange={(e) => setTenureMonths(Number(e.target.value))}
                    style={{
                      background: sliderBackground(
                        tenureMonths,
                        activePreset.minMonths,
                        activePreset.maxMonths,
                      ),
                    }}
                    className="w-full h-2 rounded-full appearance-none cursor-pointer accent-[#FF6700]"
                  />
                  <div className="flex justify-between text-[11px] font-semibold text-slate-400">
                    <span>
                      {tenureUnit === "YEARS"
                        ? `${Math.round(activePreset.minMonths / 12)} Yr`
                        : `${activePreset.minMonths} Mo`}
                    </span>
                    <span>
                      {tenureUnit === "YEARS"
                        ? `${Math.round(activePreset.maxMonths / 12)} Yr`
                        : `${activePreset.maxMonths} Mo`}
                    </span>
                  </div>
                </div>

                {/* Initial IO Period for Flexi Hybrid */}
                {variant === "FLEXI_HYBRID" && (
                  <div className="pt-3 border-t border-slate-100">
                    <label className="block text-xs font-bold text-[#002953] mb-1.5">
                      Initial Interest-Only Period
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {[12, 18, 24, 36]
                        .filter((m) => m < tenureMonths)
                        .map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setHybridIoMonths(m)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-bold border transition cursor-pointer ${
                              hybridIoMonths === m
                                ? "border-[#FF6700] bg-[#FFF4EC] text-[#FF6700]"
                                : "border-slate-200 bg-slate-50 text-slate-600"
                            }`}
                          >
                            First {m} Mo
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Right Result Panel */}
              <div className="lg:col-span-5 p-6 sm:p-8 bg-[#FAFBFD] flex flex-col justify-between space-y-5">
                <div className="space-y-4">
                  <div className="rounded-xl border border-[#D8E5FA] bg-[#F2F7FF] p-5">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      {variant === "TERM"
                        ? "Your Monthly EMI"
                        : variant === "FLEXI_HYBRID"
                          ? `Initial Interest-Only EMI (First ${emiResult.effectiveIoMonths} Mo)`
                          : "Month 1 EMI (Drop-line OD)"}
                    </p>
                    <div className="mt-1.5 flex items-baseline gap-1.5">
                      <span className="text-3xl sm:text-4xl font-extrabold text-[#002953]">
                        {formatINR(emiResult.primaryEmi)}
                      </span>
                      <span className="text-xs font-bold text-slate-500">
                        / month
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      for {tenureMonths} months at {rate}% p.a.
                    </p>

                    {variant === "FLEXI_HYBRID" && (
                      <div className="mt-3 pt-3 border-t border-[#D8E5FA] grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-500 block">
                            Subsequent EMI
                          </span>
                          <span className="font-extrabold text-[#002953]">
                            {formatINR(emiResult.secondaryEmi)}/mo
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                            Initial Savings
                          </span>
                          <span className="font-extrabold text-emerald-700">
                            {formatINR(
                              Math.max(
                                0,
                                emiResult.standardTermEmi -
                                  emiResult.primaryEmi,
                              ),
                            )}
                            /mo
                          </span>
                        </div>
                      </div>
                    )}

                    {variant === "FLEXI_TERM" && (
                      <div className="mt-3 pt-3 border-t border-[#D8E5FA] grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-500 block">
                            Avg Monthly EMI
                          </span>
                          <span className="font-extrabold text-[#002953]">
                            {formatINR(emiResult.avgMonthlyOutgo)}/mo
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] font-bold uppercase text-slate-500 block">
                            Final Month EMI
                          </span>
                          <span className="font-extrabold text-[#002953]">
                            {formatINR(emiResult.secondaryEmi)}/mo
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Donut Chart + Breakdown */}
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="h-[200px]">
                      <Chart
                        options={emiChartOptions}
                        series={[
                          Math.round(emiResult.totalPrincipalPaid),
                          Math.round(emiResult.totalInterest),
                        ]}
                        type="donut"
                        height="200px"
                        width="100%"
                      />
                    </div>
                    <div className="mt-3 space-y-2 pt-3 border-t border-slate-100 text-xs sm:text-sm">
                      <div className="flex justify-between">
                        <span className="inline-flex items-center gap-2 text-slate-600">
                          <span className="h-2.5 w-2.5 rounded-full bg-[#002953]" />
                          Principal ({principalPct}%)
                        </span>
                        <span className="font-bold text-[#002953]">
                          {formatINR(emiResult.totalPrincipalPaid)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="inline-flex items-center gap-2 text-slate-600">
                          <span className="h-2.5 w-2.5 rounded-full bg-[#FF6700]" />
                          Total Interest ({interestPct}%)
                        </span>
                        <span className="font-bold text-[#FF6700]">
                          {formatINR(emiResult.totalInterest)}
                        </span>
                      </div>
                      <div className="flex justify-between pt-2 border-t border-dashed border-slate-200">
                        <span className="font-extrabold text-[#002953]">
                          Total Amount Payable
                        </span>
                        <span className="font-extrabold text-[#002953]">
                          {formatINR(emiResult.totalPayable)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      copyQuote(
                        "EMI",
                        [
                          `*${activePreset.label} — ${VARIANT_META[variant].label}*`,
                          `Amount / Limit: ${formatINR(loanAmount)}`,
                          ...(variant !== "TERM"
                            ? [
                                `Utilized (${utilizedPct}%): ${formatINR(utilizedPrincipal)}`,
                              ]
                            : []),
                          `Rate: ${rate}% p.a. | Tenure: ${tenureMonths} Months`,
                          variant === "FLEXI_HYBRID"
                            ? `Initial IO EMI (${emiResult.effectiveIoMonths}m): ${formatINR(emiResult.primaryEmi)}/mo\nSubsequent EMI: ${formatINR(emiResult.secondaryEmi)}/mo`
                            : `Monthly EMI: ${formatINR(emiResult.primaryEmi)}/mo`,
                          `Total Interest: ${formatINR(emiResult.totalInterest)}`,
                          `Total Payable: ${formatINR(emiResult.totalPayable)}`,
                        ].join("\n"),
                      )
                    }
                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#FF6700] hover:bg-[#E55A00] py-3 px-4 text-xs sm:text-sm font-extrabold text-white shadow-sm transition cursor-pointer"
                  >
                    {copiedKey === "EMI" ? (
                      <Check size={16} />
                    ) : (
                      <Copy size={16} />
                    )}
                    {copiedKey === "EMI"
                      ? "Copied for WhatsApp"
                      : "Copy Quote for WhatsApp"}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowSchedule((prev) => !prev)}
                    className="w-full text-center text-xs font-bold text-[#002953] hover:text-[#FF6700] underline underline-offset-4 cursor-pointer"
                  >
                    {showSchedule
                      ? "Hide Repayment Schedule"
                      : "View Repayment Schedule"}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Repayment Schedule */}
          {showSchedule && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-[#F8FAFC] border-b border-slate-200">
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-[#002953]">
                    Repayment Schedule ({emiResult.schedule.length} Months)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Click a year to expand month-wise principal and interest
                    details.
                  </p>
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setScheduleView("yearly")}
                    className={`rounded-md px-3 py-1.5 cursor-pointer ${
                      scheduleView === "yearly"
                        ? "bg-[#002953] text-white"
                        : "text-slate-600"
                    }`}
                  >
                    Year-wise
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleView("monthly")}
                    className={`rounded-md px-3 py-1.5 cursor-pointer ${
                      scheduleView === "monthly"
                        ? "bg-[#002953] text-white"
                        : "text-slate-600"
                    }`}
                  >
                    Month-wise
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto max-h-[420px]">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-[#002953] text-[11px] font-bold uppercase text-white">
                    <tr>
                      <th className="px-4 py-3">Period</th>
                      <th className="px-4 py-3 text-right">Opening Balance</th>
                      <th className="px-4 py-3 text-right">Principal Paid</th>
                      <th className="px-4 py-3 text-right">Interest Paid</th>
                      <th className="px-4 py-3 text-right">Total EMI</th>
                      {variant === "FLEXI_TERM" && (
                        <th className="px-4 py-3 text-right">Dropped Limit</th>
                      )}
                      <th className="px-4 py-3 text-right">Closing Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {scheduleView === "yearly"
                      ? emiResult.yearly.map((y) => {
                          const isExpanded = Boolean(expandedYears[y.year]);
                          return (
                            <React.Fragment key={y.year}>
                              <tr
                                onClick={() =>
                                  setExpandedYears((prev) => ({
                                    ...prev,
                                    [y.year]: !prev[y.year],
                                  }))
                                }
                                className="bg-slate-50/70 hover:bg-[#FFF6EE] cursor-pointer"
                              >
                                <td className="px-4 py-3 font-extrabold text-[#002953]">
                                  <span className="inline-flex items-center gap-1.5">
                                    {isExpanded ? (
                                      <ChevronDown
                                        size={15}
                                        className="text-[#FF6700]"
                                      />
                                    ) : (
                                      <ChevronRight
                                        size={15}
                                        className="text-slate-500"
                                      />
                                    )}
                                    Year {y.year}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-right font-mono text-slate-600">
                                  {formatINR(y.openingBalance)}
                                </td>
                                <td className="px-4 py-3 text-right font-semibold text-[#002953]">
                                  {formatINR(y.principalPaid)}
                                </td>
                                <td className="px-4 py-3 text-right font-semibold text-[#FF6700]">
                                  {formatINR(y.interestPaid)}
                                </td>
                                <td className="px-4 py-3 text-right font-extrabold text-[#002953]">
                                  {formatINR(y.totalPaid)}
                                </td>
                                {variant === "FLEXI_TERM" && (
                                  <td className="px-4 py-3 text-right text-slate-400">
                                    —
                                  </td>
                                )}
                                <td className="px-4 py-3 text-right font-mono text-slate-700">
                                  {formatINR(y.closingBalance)}
                                </td>
                              </tr>
                              {isExpanded &&
                                y.months.map((m) => (
                                  <tr
                                    key={m.month}
                                    className="bg-white hover:bg-slate-50 text-[11px]"
                                  >
                                    <td className="pl-10 pr-4 py-2 font-semibold text-slate-600">
                                      Month {m.month}
                                    </td>
                                    <td className="px-4 py-2 text-right font-mono text-slate-500">
                                      {formatINR(m.openingBalance)}
                                    </td>
                                    <td className="px-4 py-2 text-right text-slate-700">
                                      {formatINR(m.principalPaid)}
                                    </td>
                                    <td className="px-4 py-2 text-right text-[#FF6700]">
                                      {formatINR(m.interestPaid)}
                                    </td>
                                    <td className="px-4 py-2 text-right font-bold text-[#002953]">
                                      {formatINR(m.emi)}
                                    </td>
                                    {variant === "FLEXI_TERM" && (
                                      <td className="px-4 py-2 text-right font-mono text-amber-700">
                                        {formatINR(m.odLimit ?? 0)}
                                      </td>
                                    )}
                                    <td className="px-4 py-2 text-right font-mono text-slate-600">
                                      {formatINR(m.closingBalance)}
                                    </td>
                                  </tr>
                                ))}
                            </React.Fragment>
                          );
                        })
                      : emiResult.schedule.map((row) => (
                          <tr key={row.month} className="hover:bg-slate-50">
                            <td className="px-4 py-2.5 font-bold text-[#002953]">
                              Month {row.month}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-slate-600">
                              {formatINR(row.openingBalance)}
                            </td>
                            <td className="px-4 py-2.5 text-right text-slate-700">
                              {formatINR(row.principalPaid)}
                            </td>
                            <td className="px-4 py-2.5 text-right text-[#FF6700]">
                              {formatINR(row.interestPaid)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-bold text-[#002953]">
                              {formatINR(row.emi)}
                            </td>
                            {variant === "FLEXI_TERM" && (
                              <td className="px-4 py-2.5 text-right font-mono text-amber-700">
                                {formatINR(row.odLimit ?? 0)}
                              </td>
                            )}
                            <td className="px-4 py-2.5 text-right font-mono text-slate-700">
                              {formatINR(row.closingBalance)}
                            </td>
                          </tr>
                        ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: LOAN ELIGIBILITY CALCULATOR (Doctor / CA / Personal)       */}
      {/* ================================================================= */}
      {activeCalc === "ELIGIBILITY" && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 bg-[#F8FAFC] px-6 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(["DOCTOR", "CA", "PL"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setEligProduct(k);
                    setEligRate(PRODUCT_PRESETS[k].defaultRate);
                  }}
                  className={`rounded-full border px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                    eligProduct === k
                      ? "border-[#FF6700] bg-[#FFF4EC] text-[#002953]"
                      : "border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  {PRODUCT_PRESETS[k].label} Eligibility
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-500">
              Checks maximum loan limit using FOIR, city tier &amp; degree/practice
              vintage.
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Inputs */}
            <div className="lg:col-span-7 p-6 sm:p-8 space-y-6 lg:border-r border-slate-200">
              {/* City Tier + Degree/Vintage */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-[#002953] mb-1.5">
                    City of Practice / Residence
                  </label>
                  <select
                    value={eligCityTier}
                    onChange={(e) => setEligCityTier(e.target.value as CityTier)}
                    className="w-full rounded-lg border-2 border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#002953] outline-none focus:border-[#FF6700]"
                  >
                    <option value="METRO">Metro (Delhi NCR, Mumbai, BLR...)</option>
                    <option value="TIER1">Tier 1 City (Pune, Jaipur, Chandigarh...)</option>
                    <option value="TIER2">Tier 2 / 3 City</option>
                  </select>
                </div>

                {eligProduct === "DOCTOR" && (
                  <div>
                    <label className="block text-xs font-extrabold text-[#002953] mb-1.5">
                      Medical Degree / Specialization
                    </label>
                    <select
                      value={eligDoctorDegree}
                      onChange={(e) =>
                        setEligDoctorDegree(e.target.value as DoctorDegree)
                      }
                      className="w-full rounded-lg border-2 border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#002953] outline-none focus:border-[#FF6700]"
                    >
                      <option value="MBBS_BDS">MBBS / BDS / BHMS / BAMS</option>
                      <option value="MD_MS">MD / MS / MDS (Post-Grad)</option>
                      <option value="DM_MCH">DM / MCh (Super-Specialist)</option>
                    </select>
                  </div>
                )}

                {eligProduct !== "PL" && (
                  <div className={eligProduct === "DOCTOR" ? "sm:col-span-2" : ""}>
                    <div className="flex justify-between text-xs font-extrabold text-[#002953] mb-1.5">
                      <span>
                        {eligProduct === "DOCTOR"
                          ? "Years Since Medical Council Registration"
                          : "ICAI Certificate of Practice (COP) Vintage"}
                      </span>
                      <span className="text-[#FF6700]">
                        {eligVintageYears} Years
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={20}
                      step={1}
                      value={eligVintageYears}
                      onChange={(e) =>
                        setEligVintageYears(Number(e.target.value))
                      }
                      style={{
                        background: sliderBackground(eligVintageYears, 1, 20),
                      }}
                      className="w-full h-2 rounded-full appearance-none cursor-pointer accent-[#FF6700]"
                    />
                  </div>
                )}
              </div>

              {/* Net Monthly Income */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <label className="text-sm font-extrabold text-[#002953]">
                    Net Monthly Income / Receipts
                  </label>
                  <div className="flex items-center rounded-lg border-2 border-slate-200 focus-within:border-[#FF6700] bg-white px-3 py-1.5">
                    <span className="text-sm font-bold text-slate-500 mr-1.5">
                      ₹
                    </span>
                    <input
                      type="number"
                      min={25000}
                      max={2000000}
                      step={5000}
                      value={eligMonthlyIncome}
                      onChange={(e) =>
                        setEligMonthlyIncome(
                          Math.min(2000000, Math.max(0, Number(e.target.value) || 0)),
                        )
                      }
                      className="w-28 bg-transparent text-right text-base font-extrabold text-[#002953] outline-none"
                    />
                  </div>
                </div>
                <input
                  type="range"
                  min={25000}
                  max={1000000}
                  step={10000}
                  value={Math.min(1000000, eligMonthlyIncome)}
                  onChange={(e) => setEligMonthlyIncome(Number(e.target.value))}
                  style={{
                    background: sliderBackground(
                      Math.min(1000000, eligMonthlyIncome),
                      25000,
                      1000000,
                    ),
                  }}
                  className="w-full h-2 rounded-full appearance-none cursor-pointer accent-[#FF6700]"
                />
              </div>

              {/* Existing Monthly EMIs */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <label className="text-sm font-extrabold text-[#002953]">
                    Existing Monthly EMIs / Obligations
                  </label>
                  <div className="flex items-center rounded-lg border-2 border-slate-200 focus-within:border-[#FF6700] bg-white px-3 py-1.5">
                    <span className="text-sm font-bold text-slate-500 mr-1.5">
                      ₹
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={500000}
                      step={2000}
                      value={eligExistingEmis}
                      onChange={(e) =>
                        setEligExistingEmis(
                          Math.min(500000, Math.max(0, Number(e.target.value) || 0)),
                        )
                      }
                      className="w-28 bg-transparent text-right text-base font-extrabold text-[#002953] outline-none"
                    />
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={300000}
                  step={5000}
                  value={Math.min(300000, eligExistingEmis)}
                  onChange={(e) => setEligExistingEmis(Number(e.target.value))}
                  style={{
                    background: sliderBackground(
                      Math.min(300000, eligExistingEmis),
                      0,
                      300000,
                    ),
                  }}
                  className="w-full h-2 rounded-full appearance-none cursor-pointer accent-[#FF6700]"
                />
              </div>

              {/* Tenure + ROI */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex justify-between text-xs font-extrabold text-[#002953] mb-1.5">
                    <span>Desired Tenure</span>
                    <span>{eligTenureMonths} Months</span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={PRODUCT_PRESETS[eligProduct].maxMonths}
                    step={6}
                    value={eligTenureMonths}
                    onChange={(e) => setEligTenureMonths(Number(e.target.value))}
                    style={{
                      background: sliderBackground(
                        eligTenureMonths,
                        12,
                        PRODUCT_PRESETS[eligProduct].maxMonths,
                      ),
                    }}
                    className="w-full h-2 rounded-full appearance-none cursor-pointer accent-[#FF6700]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs font-extrabold text-[#002953] mb-1.5">
                    <span>Expected Interest Rate</span>
                    <span>{eligRate}% p.a.</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={22}
                    step={0.25}
                    value={eligRate}
                    onChange={(e) => setEligRate(Number(e.target.value))}
                    style={{
                      background: sliderBackground(eligRate, 10, 22),
                    }}
                    className="w-full h-2 rounded-full appearance-none cursor-pointer accent-[#FF6700]"
                  />
                </div>
              </div>
            </div>

            {/* Right Output */}
            <div className="lg:col-span-5 p-6 sm:p-8 bg-[#FAFBFD] flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="rounded-xl border border-[#D8E5FA] bg-[#F2F7FF] p-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Maximum Eligible Loan Amount
                  </p>
                  <div className="mt-1.5 text-3xl sm:text-4xl font-extrabold text-[#002953]">
                    {formatINR(eligibilityResult.eligibleAmount)}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Capped for {PRODUCT_PRESETS[eligProduct].label} up to{" "}
                    {formatCompactINR(eligibilityResult.maxProductCap)}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 text-xs sm:text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      Available Monthly EMI Capacity
                    </span>
                    <span className="font-extrabold text-[#002953]">
                      {formatINR(eligibilityResult.availableEmi)}/mo
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      Estimated EMI on Eligible Loan
                    </span>
                    <span className="font-extrabold text-[#FF6700]">
                      {formatINR(eligibilityResult.estimatedEmi)}/mo
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      Permissible FOIR ({eligCityTier})
                    </span>
                    <span className="font-bold text-[#002953]">
                      {eligibilityResult.foirAllowedPct}% (Used:{" "}
                      {eligibilityResult.foirUsedPct}%)
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleUseEligibleInEmi}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#FF6700] hover:bg-[#E55A00] py-3 px-4 text-xs sm:text-sm font-extrabold text-white shadow-sm transition cursor-pointer"
                >
                  Calculate EMI for {formatCompactINR(eligibilityResult.eligibleAmount)}
                  <ArrowRight size={16} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    copyQuote(
                      "ELIG",
                      [
                        `*${PRODUCT_PRESETS[eligProduct].label} Eligibility Estimate*`,
                        `Net Monthly Income: ${formatINR(eligMonthlyIncome)}`,
                        `Existing EMIs: ${formatINR(eligExistingEmis)}`,
                        `Eligible Loan Amount: ${formatINR(eligibilityResult.eligibleAmount)}`,
                        `Approx. EMI (${eligTenureMonths}m @ ${eligRate}%): ${formatINR(eligibilityResult.estimatedEmi)}/mo`,
                      ].join("\n"),
                    )
                  }
                  className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-[#002953] bg-white hover:bg-slate-50 py-2.5 px-4 text-xs font-extrabold text-[#002953] transition cursor-pointer"
                >
                  {copiedKey === "ELIG" ? <Check size={14} /> : <Copy size={14} />}
                  {copiedKey === "ELIG"
                    ? "Copied Eligibility Quote"
                    : "Copy Eligibility Quote for WhatsApp"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: PART-PREPAYMENT CALCULATOR                                 */}
      {/* ================================================================= */}
      {activeCalc === "PREPAYMENT" && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 bg-[#F8FAFC] px-6 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#002953] mr-2">
                Prepayment Preference:
              </span>
              {(
                [
                  { id: "REDUCE_TENURE", label: "Reduce Loan Tenure" },
                  { id: "REDUCE_EMI", label: "Reduce Monthly EMI" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPrepayGoal(opt.id)}
                  className={`rounded-full border px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                    prepayGoal === opt.id
                      ? "border-[#FF6700] bg-[#FFF4EC] text-[#002953]"
                      : "border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-500">
              See interest saved by paying a lump sum toward your outstanding
              principal.
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Inputs */}
            <div className="lg:col-span-7 p-6 sm:p-8 space-y-6 lg:border-r border-slate-200">
              <div className="space-y-2.5">
                <div className="flex justify-between items-center gap-3">
                  <label className="text-sm font-extrabold text-[#002953]">
                    Outstanding Principal Balance
                  </label>
                  <div className="flex items-center rounded-lg border-2 border-slate-200 focus-within:border-[#FF6700] bg-white px-3 py-1.5">
                    <span className="text-sm font-bold text-slate-500 mr-1.5">
                      ₹
                    </span>
                    <input
                      type="number"
                      min={50000}
                      max={10000000}
                      step={25000}
                      value={prepayOutstanding}
                      onChange={(e) => {
                        const v = Math.min(
                          10000000,
                          Math.max(0, Number(e.target.value) || 0),
                        );
                        setPrepayOutstanding(v);
                        if (prepayAmount > v) setPrepayAmount(v);
                      }}
                      className="w-32 bg-transparent text-right text-base font-extrabold text-[#002953] outline-none"
                    />
                  </div>
                </div>
                <input
                  type="range"
                  min={100000}
                  max={8000000}
                  step={50000}
                  value={Math.min(8000000, prepayOutstanding)}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setPrepayOutstanding(v);
                    if (prepayAmount > v) setPrepayAmount(v);
                  }}
                  style={{
                    background: sliderBackground(
                      Math.min(8000000, prepayOutstanding),
                      100000,
                      8000000,
                    ),
                  }}
                  className="w-full h-2 rounded-full appearance-none cursor-pointer accent-[#FF6700]"
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex justify-between items-center gap-3">
                  <label className="text-sm font-extrabold text-[#002953]">
                    Part-Prepayment Amount
                  </label>
                  <div className="flex items-center rounded-lg border-2 border-[#FF6700] bg-[#FFF8F3] px-3 py-1.5">
                    <span className="text-sm font-bold text-[#FF6700] mr-1.5">
                      ₹
                    </span>
                    <input
                      type="number"
                      min={10000}
                      max={prepayOutstanding}
                      step={10000}
                      value={prepayAmount}
                      onChange={(e) =>
                        setPrepayAmount(
                          Math.min(
                            prepayOutstanding,
                            Math.max(0, Number(e.target.value) || 0),
                          ),
                        )
                      }
                      className="w-32 bg-transparent text-right text-base font-extrabold text-[#FF6700] outline-none"
                    />
                  </div>
                </div>
                <input
                  type="range"
                  min={10000}
                  max={Math.max(10000, prepayOutstanding)}
                  step={10000}
                  value={Math.min(prepayAmount, prepayOutstanding)}
                  onChange={(e) => setPrepayAmount(Number(e.target.value))}
                  style={{
                    background: sliderBackground(
                      Math.min(prepayAmount, prepayOutstanding),
                      10000,
                      Math.max(10000, prepayOutstanding),
                    ),
                  }}
                  className="w-full h-2 rounded-full appearance-none cursor-pointer accent-[#FF6700]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex justify-between text-xs font-extrabold text-[#002953] mb-1.5">
                    <span>Interest Rate (p.a.)</span>
                    <span>{prepayRate}%</span>
                  </div>
                  <input
                    type="range"
                    min={9}
                    max={24}
                    step={0.25}
                    value={prepayRate}
                    onChange={(e) => setPrepayRate(Number(e.target.value))}
                    style={{
                      background: sliderBackground(prepayRate, 9, 24),
                    }}
                    className="w-full h-2 rounded-full appearance-none cursor-pointer accent-[#FF6700]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs font-extrabold text-[#002953] mb-1.5">
                    <span>Remaining Tenure</span>
                    <span>{prepayMonthsLeft} Months</span>
                  </div>
                  <input
                    type="range"
                    min={6}
                    max={96}
                    step={6}
                    value={prepayMonthsLeft}
                    onChange={(e) =>
                      setPrepayMonthsLeft(Number(e.target.value))
                    }
                    style={{
                      background: sliderBackground(prepayMonthsLeft, 6, 96),
                    }}
                    className="w-full h-2 rounded-full appearance-none cursor-pointer accent-[#FF6700]"
                  />
                </div>
              </div>
            </div>

            {/* Right Output */}
            <div className="lg:col-span-5 p-6 sm:p-8 bg-[#FAFBFD] flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                    Total Interest Saved
                  </p>
                  <div className="mt-1 text-3xl sm:text-4xl font-extrabold text-emerald-700">
                    {formatINR(prepayResult.interestSaved)}
                  </div>
                  <p className="mt-1 text-xs font-semibold text-emerald-800">
                    {prepayGoal === "REDUCE_TENURE"
                      ? `Closes ${prepayResult.monthsSaved} Months early (${prepayResult.newMonths} Months left)`
                      : `Monthly EMI drops by ${formatINR(prepayResult.emiSaved)}/mo`}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="h-[190px]">
                    <Chart
                      options={prepayChartOptions}
                      series={[
                        Math.round(prepayResult.interestSaved),
                        Math.round(prepayResult.newTotalInterest),
                      ]}
                      type="donut"
                      height="190px"
                      width="100%"
                    />
                  </div>
                  <div className="mt-2 pt-2 border-t border-slate-100 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Current EMI</span>
                      <span className="font-bold text-[#002953]">
                        {formatINR(prepayResult.currentEmi)}/mo
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">Revised EMI</span>
                      <span className="font-bold text-[#FF6700]">
                        {formatINR(prepayResult.newEmi)}/mo
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">
                        Revised Principal Balance
                      </span>
                      <span className="font-bold text-[#002953]">
                        {formatINR(prepayResult.newPrincipal)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  copyQuote(
                    "PREPAY",
                    [
                      `*Part-Prepayment Savings Quote*`,
                      `Outstanding: ${formatINR(prepayOutstanding)} | Part-Payment: ${formatINR(prepayAmount)}`,
                      `Total Interest Saved: ${formatINR(prepayResult.interestSaved)}`,
                      prepayGoal === "REDUCE_TENURE"
                        ? `Months Saved: ${prepayResult.monthsSaved} (${prepayResult.newMonths} Months remaining)`
                        : `New Monthly EMI: ${formatINR(prepayResult.newEmi)} (Saves ${formatINR(prepayResult.emiSaved)}/mo)`,
                    ].join("\n"),
                  )
                }
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#FF6700] hover:bg-[#E55A00] py-3 px-4 text-xs sm:text-sm font-extrabold text-white shadow-sm transition cursor-pointer"
              >
                {copiedKey === "PREPAY" ? (
                  <Check size={16} />
                ) : (
                  <Copy size={16} />
                )}
                {copiedKey === "PREPAY"
                  ? "Copied Prepayment Quote"
                  : "Copy Prepayment Quote for WhatsApp"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: FLEXI DAY-WISE INTEREST CALCULATOR                         */}
      {/* ================================================================= */}
      {activeCalc === "FLEXI_DAYWISE" && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 bg-[#F8FAFC] px-6 py-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-[#002953]">
              Flexi Loan Day-Wise Interest Calculator
            </h2>
            <span className="text-xs text-slate-500">
              Interest is calculated daily only on the funds you withdraw and
              hold.
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-7 p-6 sm:p-8 space-y-6 lg:border-r border-slate-200">
              <div className="space-y-2.5">
                <div className="flex justify-between items-center gap-3">
                  <label className="text-sm font-extrabold text-[#002953]">
                    Sanctioned Flexi Limit
                  </label>
                  <div className="flex items-center rounded-lg border-2 border-slate-200 focus-within:border-[#FF6700] bg-white px-3 py-1.5">
                    <span className="text-sm font-bold text-slate-500 mr-1.5">
                      ₹
                    </span>
                    <input
                      type="number"
                      min={100000}
                      max={10000000}
                      step={50000}
                      value={flexiLimit}
                      onChange={(e) => {
                        const v = Math.min(
                          10000000,
                          Math.max(0, Number(e.target.value) || 0),
                        );
                        setFlexiLimit(v);
                        if (flexiWithdrawn > v) setFlexiWithdrawn(v);
                      }}
                      className="w-32 bg-transparent text-right text-base font-extrabold text-[#002953] outline-none"
                    />
                  </div>
                </div>
                <input
                  type="range"
                  min={200000}
                  max={10000000}
                  step={50000}
                  value={flexiLimit}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setFlexiLimit(v);
                    if (flexiWithdrawn > v) setFlexiWithdrawn(v);
                  }}
                  style={{
                    background: sliderBackground(flexiLimit, 200000, 10000000),
                  }}
                  className="w-full h-2 rounded-full appearance-none cursor-pointer accent-[#FF6700]"
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex justify-between items-center gap-3">
                  <label className="text-sm font-extrabold text-[#002953]">
                    Initial Amount Withdrawn (Day 1)
                  </label>
                  <div className="flex items-center rounded-lg border-2 border-slate-200 focus-within:border-[#FF6700] bg-white px-3 py-1.5">
                    <span className="text-sm font-bold text-slate-500 mr-1.5">
                      ₹
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={flexiLimit}
                      step={25000}
                      value={flexiWithdrawn}
                      onChange={(e) => {
                        const v = Math.min(
                          flexiLimit,
                          Math.max(0, Number(e.target.value) || 0),
                        );
                        setFlexiWithdrawn(v);
                        if (flexiPartPayAmt > v) setFlexiPartPayAmt(v);
                      }}
                      className="w-32 bg-transparent text-right text-base font-extrabold text-[#002953] outline-none"
                    />
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(100000, flexiLimit)}
                  step={25000}
                  value={Math.min(flexiWithdrawn, flexiLimit)}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setFlexiWithdrawn(v);
                    if (flexiPartPayAmt > v) setFlexiPartPayAmt(v);
                  }}
                  style={{
                    background: sliderBackground(
                      Math.min(flexiWithdrawn, flexiLimit),
                      0,
                      Math.max(100000, flexiLimit),
                    ),
                  }}
                  className="w-full h-2 rounded-full appearance-none cursor-pointer accent-[#FF6700]"
                />
              </div>

              {/* Mid-month Part Payment */}
              <div className="rounded-xl border border-[#FFD6B8] bg-[#FFF8F2] p-4 space-y-4">
                <div className="flex justify-between items-center gap-2">
                  <label className="text-xs sm:text-sm font-extrabold text-[#002953]">
                    Mid-Month Part-Payment
                  </label>
                  <span className="text-sm font-extrabold text-[#FF6700]">
                    {formatINR(flexiPartPayAmt)} on Day {flexiPartPayDay}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(50000, flexiWithdrawn)}
                  step={25000}
                  value={Math.min(flexiPartPayAmt, flexiWithdrawn)}
                  onChange={(e) => setFlexiPartPayAmt(Number(e.target.value))}
                  style={{
                    background: sliderBackground(
                      Math.min(flexiPartPayAmt, flexiWithdrawn),
                      0,
                      Math.max(50000, flexiWithdrawn),
                    ),
                  }}
                  className="w-full h-2 rounded-full appearance-none cursor-pointer accent-[#FF6700]"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex justify-between text-[11px] font-bold text-[#002953] mb-1">
                      <span>Part-Payment Day</span>
                      <span>Day {flexiPartPayDay}</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={flexiCycleDays - 1}
                      step={1}
                      value={flexiPartPayDay}
                      onChange={(e) =>
                        setFlexiPartPayDay(Number(e.target.value))
                      }
                      style={{
                        background: sliderBackground(
                          flexiPartPayDay,
                          1,
                          flexiCycleDays - 1,
                        ),
                      }}
                      className="w-full h-1.5 rounded-full appearance-none cursor-pointer accent-[#FF6700]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] font-bold text-[#002953] mb-1">
                      <span>Billing Cycle / Rate</span>
                      <span>
                        {flexiCycleDays}d @ {flexiRate}%
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <select
                        value={flexiCycleDays}
                        onChange={(e) =>
                          setFlexiCycleDays(Number(e.target.value))
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-[#002953]"
                      >
                        <option value={28}>28 Days</option>
                        <option value={30}>30 Days</option>
                        <option value={31}>31 Days</option>
                      </select>
                      <input
                        type="number"
                        min={8}
                        max={26}
                        step={0.25}
                        value={flexiRate}
                        onChange={(e) =>
                          setFlexiRate(
                            Math.min(26, Math.max(8, Number(e.target.value) || 8)),
                          )
                        }
                        className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right text-xs font-bold text-[#002953]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Output */}
            <div className="lg:col-span-5 p-6 sm:p-8 bg-[#FAFBFD] flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="rounded-xl border border-[#D8E5FA] bg-[#F2F7FF] p-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Actual Interest for {flexiCycleDays} Days
                  </p>
                  <div className="mt-1.5 text-3xl sm:text-4xl font-extrabold text-[#002953]">
                    {formatINR(flexiDaywiseResult.actualInterest)}
                  </div>
                  <p className="mt-1 text-xs font-semibold text-emerald-700">
                    Saves {formatINR(flexiDaywiseResult.savedVsLimit)} vs Full
                    Sanctioned Limit ({formatINR(flexiDaywiseResult.fullLimitInterest)})
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 text-xs sm:text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      Phase 1 (Days 1–{flexiDaywiseResult.phase1Days} on{" "}
                      {formatCompactINR(flexiWithdrawn)})
                    </span>
                    <span className="font-bold text-[#002953]">
                      {formatINR(flexiDaywiseResult.phase1Interest)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      Phase 2 ({flexiDaywiseResult.phase2Days} Days on{" "}
                      {formatCompactINR(flexiDaywiseResult.phase2Balance)})
                    </span>
                    <span className="font-bold text-[#FF6700]">
                      {formatINR(flexiDaywiseResult.phase2Interest)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2.5 border-t border-dashed border-slate-200">
                    <span className="font-bold text-emerald-700">
                      Saved via Mid-Month Part-Pay
                    </span>
                    <span className="font-extrabold text-emerald-700">
                      {formatINR(flexiDaywiseResult.savedByPartPay)}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  copyQuote(
                    "DAYWISE",
                    [
                      `*Flexi Day-Wise Interest Estimate (${flexiCycleDays} Days)*`,
                      `Sanctioned Limit: ${formatINR(flexiLimit)}`,
                      `Withdrawn Day 1: ${formatINR(flexiWithdrawn)} | Part-Pay Day ${flexiPartPayDay}: ${formatINR(flexiPartPayAmt)}`,
                      `Interest Payable: ${formatINR(flexiDaywiseResult.actualInterest)}`,
                      `Saved vs Full Limit: ${formatINR(flexiDaywiseResult.savedVsLimit)}`,
                    ].join("\n"),
                  )
                }
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#FF6700] hover:bg-[#E55A00] py-3 px-4 text-xs sm:text-sm font-extrabold text-white shadow-sm transition cursor-pointer"
              >
                {copiedKey === "DAYWISE" ? (
                  <Check size={16} />
                ) : (
                  <Copy size={16} />
                )}
                {copiedKey === "DAYWISE"
                  ? "Copied Day-Wise Quote"
                  : "Copy Day-Wise Quote for WhatsApp"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
