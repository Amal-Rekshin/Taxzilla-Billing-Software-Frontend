import {
  CheckCircle,
  ChevronLeft,
  HelpCircle,
  PlayCircle,
  X,
  Gift
} from 'lucide-react';
import { useState } from 'react';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function LoyaltyPointsView({ onNavigateToSale }) {
  // Step flow state: 'landing' | 'setup'
  const [currentStep, setCurrentStep] = useState('landing');
  // Wizard setup sub-step: 1 (Reward Setup) | 2 (Redeem Setup)
  const [setupSubStep, setSetupSubStep] = useState(1);

  // Video Popup State
  const [isVideoOpen, setIsVideoOpen] = useState(false);

  // Landing Carousel Slide State
  const [landingSlide, setLandingSlide] = useState(0);

  // Form Field States
  // Step 1: Reward Setup
  const [loyaltyConversionAmount, setLoyaltyConversionAmount] = useState('');
  const [minInvoiceForEarning, setMinInvoiceForEarning] = useState('');
  const [setPointExpiry, setSetPointExpiry] = useState(true);
  const [pointExpiryDays, setPointExpiryDays] = useState('');

  // Step 2: Redeem Setup
  const [redemptionAmount, setRedemptionAmount] = useState('');
  const [maxInvoicePercent, setMaxInvoicePercent] = useState('');
  const [minInvoiceForRedemption, setMinInvoiceForRedemption] = useState('');

  const slides = [
    {
      title: 'Increase Repeat Users',
      subtitle: 'Make users come to your stores again and again',
    },
    {
      title: 'Build Customer Loyalty',
      subtitle: 'Reward customers with discounts on every purchase',
    },
  ];

  return (
    <div className="flex-1 bg-slate-100/60 font-sans flex flex-col min-h-full">
      {/* Top Header Search & Action Bar */}
      <TopNavbar
        onNavigateToSale={onNavigateToSale}
      />

      {/* Sub Title Header */}
      <div className="px-3 sm:px-6 pt-3 shrink-0">
        <PageSectionHeader
          icon={Gift}
          title={currentStep === 'landing' ? 'Loyalty Points' : 'Loyalty Points Setup'}
          description="Reward repeat customers with points they can redeem on future purchases."
          onBack={currentStep === 'setup' ? () => {
            if (setupSubStep === 2) {
              setSetupSubStep(1);
            } else {
              setCurrentStep('landing');
            }
          } : undefined}
          backLabel={setupSubStep === 2 ? 'Back to previous setup step' : 'Back to Loyalty Points'}
        />
      </div>

      {/* STEP 1: LANDING PAGE FLOW */}
      {currentStep === 'landing' && (
        <div className="flex-1 p-6 flex flex-col items-center justify-center">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs w-full max-w-4xl p-12 flex flex-col items-center justify-center min-h-[480px]">
            {/* SVG Hero Illustration */}
            <div className="relative mb-6">
              <div className="w-28 h-28 rounded-full bg-sky-100 flex items-center justify-center relative">
                <div className="w-20 h-20 rounded-full border-4 border-sky-400 border-t-transparent animate-spin-slow flex items-center justify-center">
                  <div className="w-10 h-10 rounded-full bg-sky-400 flex items-center justify-center text-white">
                    <svg
                      className="w-6 h-6"
                      fill="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
                    </svg>
                  </div>
                </div>
                {/* Decorative Sparkles */}
                <div className="absolute -top-1 -right-1 text-sky-400 font-bold text-lg">
                  ✦
                </div>
                <div className="absolute -bottom-1 -left-1 text-sky-400 font-bold text-sm">
                  ✦
                </div>
              </div>
            </div>

            {/* Title & Subtitle */}
            <h2 className="text-xl font-extrabold text-slate-900 mb-1">
              {slides[landingSlide].title}
            </h2>
            <p className="text-xs text-slate-500 font-medium mb-6">
              {slides[landingSlide].subtitle}
            </p>

            {/* Slider Dots & Chevrons */}
            <div className="flex items-center gap-4 mb-10 select-none">
              <button
                type="button"
                onClick={() => setLandingSlide(landingSlide === 0 ? 1 : 0)}
                className="text-slate-400 hover:text-slate-600 transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setLandingSlide(0)}
                  className={`transition-all duration-300 ${landingSlide === 0
                      ? 'w-6 h-1.5 rounded-full bg-slate-700'
                      : 'w-1.5 h-1.5 rounded-full bg-slate-300'
                    }`}
                />
                <button
                  type="button"
                  onClick={() => setLandingSlide(1)}
                  className={`transition-all duration-300 ${landingSlide === 1
                      ? 'w-6 h-1.5 rounded-full bg-slate-700'
                      : 'w-1.5 h-1.5 rounded-full bg-slate-300'
                    }`}
                />
              </div>

             <button
                type="button"
                onClick={() => setLandingSlide(landingSlide === 0 ? 1 : 0)}
                className="text-slate-400 hover:text-slate-600 transition"
              >
                <ChevronLeft className="w-4 h-4 rotate-180" />
              </button>
            </div>

            {/* 3 Step Flow Diagram */}
            <div className="flex items-center justify-center gap-6 mb-12 w-full max-w-xl">
              {/* Step 1 */}
              <div className="flex flex-col items-center text-center space-y-2 flex-1">
                <div className="w-10 h-10 rounded-full bg-slate-100 font-extrabold text-slate-600 text-sm flex items-center justify-center">
                  1
                </div>
                <span className="text-[11px] font-semibold text-slate-600 leading-tight">
                  Setup value for loyalty points
                </span>
              </div>

              {/* Dotted Line */}
              <div className="border-t-2 border-dashed border-slate-300 w-12 shrink-0 mb-6" />

              {/* Step 2 */}
              <div className="flex flex-col items-center text-center space-y-2 flex-1">
                <div className="w-10 h-10 rounded-full bg-slate-100 font-extrabold text-slate-600 text-sm flex items-center justify-center">
                  2
                </div>
                <span className="text-[11px] font-semibold text-slate-600 leading-tight">
                  Configure redeeming these points
                </span>
              </div>

              {/* Dotted Line */}
              <div className="border-t-2 border-dashed border-slate-300 w-12 shrink-0 mb-6" />

              {/* Step 3 */}
              <div className="flex flex-col items-center text-center space-y-2 flex-1">
                <div className="w-10 h-10 rounded-full bg-slate-100 font-extrabold text-slate-600 text-sm flex items-center justify-center">
                  3
                </div>
                <span className="text-[11px] font-semibold text-slate-600 leading-tight">
                  Reward customers with discounts
                </span>
              </div>
            </div>

            {/* Action Buttons: Watch Video & Setup Now */}
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setIsVideoOpen(true)}
                className="flex items-center gap-2 border border-rose-300 text-rose-600 hover:bg-rose-50 font-extrabold text-xs px-6 py-2.5 rounded-full transition cursor-pointer"
              >
                <PlayCircle className="w-4 h-4 text-rose-500" />
                <span>Watch Video</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCurrentStep('setup');
                  setSetupSubStep(1);
                }}
                className="bg-[#753c8d] hover:bg-[#632d78] text-white font-extrabold text-xs px-8 py-2.5 rounded-full shadow transition cursor-pointer"
              >
                Setup Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: SETUP WIZARD FLOW */}
      {currentStep === 'setup' && (
        <div className="flex-1 bg-white flex flex-col justify-between overflow-hidden">
          <div className="flex-1 flex overflow-hidden">
            {/* Left Graphic Banner Column */}
            <div className="w-96 bg-[#FFFBEB] border-r border-amber-100/60 p-8 flex items-center justify-center relative overflow-hidden shrink-0">
              {setupSubStep === 1 ? (
                /* Phone with Coins Illustration */
                <div className="relative w-full max-w-xs flex flex-col items-center">
                  <div className="w-48 h-80 bg-amber-500 rounded-3xl border-4 border-amber-400 p-3 shadow-xl relative overflow-hidden flex flex-col items-center justify-end">
                    <div className="w-full h-full bg-sky-50 rounded-2xl relative p-4 flex flex-col items-center justify-center">
                      <div className="w-16 h-28 bg-[#8B4513]/20 rounded-full mb-4" />
                      {/* Hand dropping coin */}
                      <div className="absolute top-12 left-4 w-32 h-16 bg-[#FDEBD9] rounded-full border-2 border-amber-200 transform -rotate-12 shadow" />
                    </div>
                  </div>

                  {/* Floating Gold Coins */}
                  <div className="absolute -top-4 right-4 w-16 h-16 bg-amber-400 rounded-full border-4 border-amber-300 shadow-lg flex items-center justify-center font-bold text-amber-100 text-xs">
                    ✦
                  </div>
                  <div className="absolute top-12 -right-2 w-12 h-12 bg-amber-400 rounded-full border-2 border-amber-300 shadow-md" />
                  <div className="absolute bottom-16 -left-6 w-20 h-20 bg-amber-400 rounded-full border-4 border-amber-300 shadow-xl" />
                  <div className="absolute bottom-10 left-8 w-16 h-16 bg-amber-400 rounded-full border-2 border-amber-300 shadow-md" />
                  <div className="absolute bottom-4 right-6 w-10 h-10 bg-amber-400 rounded-full border border-amber-300 shadow" />
                </div>
              ) : (
                /* Wallet and Phone Coin Transfer Illustration */
                <div className="relative w-full max-w-xs flex items-center justify-center gap-4">
                  {/* Wallet */}
                  <div className="w-36 h-24 bg-rose-200 rounded-2xl border-2 border-rose-300 p-2 shadow-lg relative flex items-center justify-end">
                    <div className="w-6 h-6 rounded-full bg-white border border-rose-400 flex items-center justify-center">
                      <div className="w-2 h-2 rounded-full bg-rose-400" />
                    </div>
                  </div>

                  {/* Phone */}
                  <div className="w-28 h-44 bg-amber-500 rounded-2xl border-4 border-amber-400 p-2 shadow-xl flex flex-col items-center justify-center">
                    <div className="w-full h-full bg-sky-50 rounded-xl flex items-center justify-center relative">
                      <div className="w-10 h-10 bg-[#753c8d] transform rotate-45 rounded-sm flex items-center justify-center text-white font-black text-xs">
                        V
                      </div>
                    </div>
                  </div>

                  {/* Curved Arrow & Coins */}
                  <div className="absolute -top-2 left-10 w-12 h-12 bg-amber-400 rounded-full border-2 border-amber-300 shadow" />
                  <div className="absolute bottom-4 left-2 w-14 h-14 bg-amber-400 rounded-full border-2 border-amber-300 shadow" />
                </div>
              )}
            </div>

            {/* Right Setup Form Content Column */}
            <div className="flex-1 p-10 overflow-y-auto max-w-3xl">
              {/* Stepper Header (1 Reward Setup ------ 2 Redeem Setup) */}
              <div className="flex items-center gap-4 mb-8">
                {/* Step 1 Pill */}
                <div className="flex items-center gap-2">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold ${setupSubStep === 1
                        ? 'bg-sky-600 text-white'
                        : 'bg-emerald-500 text-white'
                      }`}
                  >
                    {setupSubStep > 1 ? (
                      <CheckCircle className="w-5 h-5 text-white" />
                    ) : (
                      '1'
                    )}
                  </div>
                  <span
                    className={`text-xs font-extrabold ${setupSubStep === 1 ? 'text-slate-900' : 'text-slate-600'
                      }`}
                  >
                    Reward Setup
                  </span>
                </div>

                {/* Progress Bar Line */}
                <div className="w-24 h-0.5 bg-slate-200" />

                {/* Step 2 Pill */}
                <div className="flex items-center gap-2">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold ${setupSubStep === 2
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-200 text-slate-500'
                      }`}
                  >
                    2
                  </div>
                  <span
                    className={`text-xs font-extrabold ${setupSubStep === 2 ? 'text-slate-900' : 'text-slate-400'
                      }`}
                  >
                    Redeem Setup
                  </span>
                </div>
              </div>

              {/* SUB-STEP 1: REWARD SETUP */}
              {setupSubStep === 1 && (
                <div className="space-y-6">
                  <h2 className="text-base font-extrabold text-slate-900">
                    Reward Setup
                  </h2>

                  {/* Loyalty Point Conversion */}
                  <div>
                    <label className="block text-xs font-extrabold text-slate-600 mb-1.5 flex items-center gap-1">
                      <span>Loyalty Point Conversion *</span>
                      <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
                    </label>
                    <div className="flex items-center gap-3">
                      <div className="relative w-44">
                        <span className="absolute left-3 top-2.5 text-slate-400 text-xs font-bold">
                          ₹
                        </span>
                        <input
                          type="number"
                          placeholder="Enter Amount"
                          value={loyaltyConversionAmount}
                          onChange={(e) =>
                            setLoyaltyConversionAmount(e.target.value)
                          }
                          className="w-full border border-slate-300 rounded-lg pl-7 pr-3 py-2 text-xs text-slate-800 outline-none focus:border-sky-500"
                        />
                      </div>
                      <span className="text-xs font-bold text-slate-500">=</span>
                      <div className="bg-amber-50 border border-amber-200/80 rounded-lg px-4 py-2 text-xs font-extrabold text-slate-700">
                        1 Point
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1.5">
                      Award a loyalty point to your customers for all of their purchases at your store.
                    </p>
                  </div>

                  <hr className="border-slate-100 my-4" />

                  {/* Minimum Value of Invoice for Earning Points */}
                  <div>
                    <label className="block text-xs font-extrabold text-slate-600 mb-1.5">
                      Minimum Value of Invoice for Earning Points
                    </label>
                    <div className="w-full max-w-md">
                      <input
                        type="number"
                        placeholder="Enter Amount"
                        value={minInvoiceForEarning}
                        onChange={(e) => setMinInvoiceForEarning(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 outline-none focus:border-sky-500"
                      />
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1.5">
                      Customers must spend above your specified amount to get Loyalty points in each transaction.
                    </p>
                  </div>

                  {/* Set Point Expiry */}
                  <div className="pt-2">
                    <label className="flex items-center gap-2 cursor-pointer mb-2">
                      <input
                        type="checkbox"
                        checked={setPointExpiry}
                        onChange={(e) => setSetPointExpiry(e.target.checked)}
                        className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600 cursor-pointer"
                      />
                      <span className="text-xs font-extrabold text-slate-700 flex items-center gap-1">
                        <span>Set Point Expiry *</span>
                        <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
                      </span>
                    </label>

                    {setPointExpiry && (
                      <div className="w-full max-w-md relative">
                        <input
                          type="number"
                          placeholder="Enter Days"
                          value={pointExpiryDays}
                          onChange={(e) => setPointExpiryDays(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg px-3 py-2 pr-12 text-xs text-slate-800 outline-none focus:border-sky-500"
                        />
                        <span className="absolute right-3 top-2.5 text-xs font-bold text-slate-400">
                          Days
                        </span>
                      </div>
                    )}
                    <p className="text-[11px] text-slate-400 mt-1.5">
                      Points awarded will expire after the specified period.
                    </p>
                  </div>
                </div>
              )}

              {/* SUB-STEP 2: REDEEM SETUP */}
              {setupSubStep === 2 && (
                <div className="space-y-6">
                  <h2 className="text-base font-extrabold text-slate-900">
                    Redeem Setup
                  </h2>

                  {/* Redemption Value */}
                  <div>
                    <label className="block text-xs font-extrabold text-slate-600 mb-1.5 flex items-center gap-1">
                      <span>Redemption Value *</span>
                      <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
                    </label>
                    <div className="flex items-center gap-3">
                      <div className="bg-amber-50 border border-amber-200/80 rounded-lg px-4 py-2 text-xs font-extrabold text-slate-700">
                        1 Point
                      </div>
                      <span className="text-xs font-bold text-slate-500">=</span>
                      <div className="relative w-44">
                        <span className="absolute left-3 top-2.5 text-slate-400 text-xs font-bold">
                          ₹
                        </span>
                        <input
                          type="number"
                          placeholder="Enter Amount"
                          value={redemptionAmount}
                          onChange={(e) => setRedemptionAmount(e.target.value)}
                          className="w-full border border-slate-300 rounded-lg pl-7 pr-3 py-2 text-xs text-slate-800 outline-none focus:border-sky-500"
                        />
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1.5">
                      Define the value of each Loyalty point for claiming discount.
                    </p>
                  </div>

                  <hr className="border-slate-100 my-4" />

                  {/* Maximum % of Invoice Value */}
                  <div>
                    <label className="block text-xs font-extrabold text-slate-600 mb-1.5">
                      Maximum % of Invoice Value
                    </label>
                    <div className="w-full max-w-md">
                      <input
                        type="number"
                        placeholder="Maximum % of Invoice Value"
                        value={maxInvoicePercent}
                        onChange={(e) => setMaxInvoicePercent(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 outline-none focus:border-sky-500"
                      />
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1.5">
                      Maximum Loyalty discount redeemed will be the specified % of invoice value.
                    </p>
                  </div>

                  {/* Minimum Invoice Value Needed to Start Redemption */}
                  <div>
                    <label className="block text-xs font-extrabold text-slate-600 mb-1.5">
                      Minimum Invoice Value Needed to Start Redemption
                    </label>
                    <div className="w-full max-w-md">
                      <input
                        type="number"
                        placeholder="Enter Amount"
                        value={minInvoiceForRedemption}
                        onChange={(e) =>
                          setMinInvoiceForRedemption(e.target.value)
                        }
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 outline-none focus:border-sky-500"
                      />
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1.5">
                      Invoices below the given amount will not be able to redeem any loyalty discount.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Footer Action Bar (Proceed / Finish Setup) */}
          <div className="px-10 py-4 bg-white border-t border-slate-200 flex items-center justify-end shrink-0">
            {setupSubStep === 1 ? (
              <button
                type="button"
                onClick={() => setSetupSubStep(2)}
                className="bg-[#753c8d] hover:bg-[#632d78] text-white font-extrabold text-xs px-8 py-2.5 rounded-full shadow cursor-pointer transition"
              >
                Proceed
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  alert('Loyalty Points Setup completed successfully!');
                  setCurrentStep('landing');
                  setSetupSubStep(1);
                }}
                className="bg-[#753c8d] hover:bg-[#632d78] text-white font-extrabold text-xs px-8 py-2.5 rounded-full shadow cursor-pointer transition"
              >
                Finish Setup
              </button>
            )}
          </div>
        </div>
      )}

      {/* WATCH VIDEO MODAL POPUP */}
      {isVideoOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 rounded-2xl shadow-2xl border border-slate-700 w-full max-w-2xl overflow-hidden font-sans">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <PlayCircle className="w-4 h-4 text-rose-500" />
                <span>How to use Loyalty Points in Taxzilla</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsVideoOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-full transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Video Player Embed / Container */}
            <div className="relative w-full aspect-video bg-black flex items-center justify-center">
              <iframe
                className="w-full h-full"
                src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1"
                title="Loyalty Points Tutorial"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 bg-slate-900 border-t border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-400">
                Learn how to setup & reward repeat customers.
              </span>
              <button
                type="button"
                onClick={() => setIsVideoOpen(false)}
                className="bg-slate-800 hover:bg-slate-700 text-white font-bold px-4 py-1.5 rounded-full border border-slate-700 transition cursor-pointer"
              >
                Close Video
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
