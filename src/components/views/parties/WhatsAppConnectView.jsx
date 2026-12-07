import { CheckSquare, MoreVertical, Play, Square, MessageCircle } from "lucide-react";
import { useState } from "react";
import NonBlurQr from "../../../assets/NonBlurQR.png";
import TopNavbar from "../../common/TopNavbar";
import PageSectionHeader from '../../common/PageSectionHeader';

export default function WhatsAppConnectView() {
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [youtubeVideoVisible, setYoutubeVideoVisible] = useState(false);

  return (
    <div className="flex flex-col h-full bg-[#eef2f6] font-sans overflow-hidden">
      {/* Top Navbar */}
      <TopNavbar />

      {/* Title Subheader */}
      <div className="px-3 sm:px-6 pt-3 shrink-0">
      <PageSectionHeader
        icon={MessageCircle}
        title="WhatsApp Connect"
        description="Connect WhatsApp to share invoices and reminders with your customers."
        actions={<>
        <button
          onClick={() => setYoutubeVideoVisible(true)}
          className="flex items-center gap-1.5 text-rose-600 hover:text-rose-700 font-semibold text-xs transition cursor-pointer"
        >
          <div className="w-9 p-3 h-4 bg-rose-600 rounded flex items-center justify-center text-white shadow-2xs">
            <Play className="w-3 h-3  text-white" />
          </div>
        </button>
        </>}
      />
      </div>

      {/* Main Split Section */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Panel - Feature Illustration & Description */}
        <div className="w-1/2 bg-[#eef4fd] flex flex-col items-center justify-between p-8 border-r border-slate-200/80">
          <div className="flex-1 flex flex-col items-center justify-center space-y-6 w-full max-w-lg">
            {/* Mockup Graphic Screen */}
            <div className="relative w-full bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden p-4">
              {/* Header bar of mockup */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-3">
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-rose-400"></div>
                  <div className="w-2.5 h-2.5 rounded-full bg-amber-400"></div>
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-400"></div>
                </div>
                <span className="text-[10px] text-slate-400 font-medium">
                  Party Smart Connect
                </span>
              </div>

              {/* Chat Interface Mockup */}
              <div className="flex gap-3 h-52">
                {/* Left Contacts List */}
                <div className="w-1/3 border-r border-slate-100 pr-2 space-y-2 text-[10px]">
                  <div className="p-1.5 bg-slate-100 rounded text-slate-700 font-bold truncate">
                    Sumit Enterprises
                  </div>
                  <div className="p-1.5 bg-emerald-50 rounded text-emerald-700 font-semibold truncate">
                    Suresh Enterprises
                  </div>
                  <div className="p-1.5 text-slate-400 truncate">
                    Vikas Traders
                  </div>
                </div>

                {/* Main Chat Conversation */}
                <div className="flex-1 flex flex-col justify-between text-[11px]">
                  <div className="space-y-2">
                    <div className="bg-slate-100 p-2 rounded-lg max-w-[80%] text-slate-700">
                      Hi, Can you send me my last invoice?
                    </div>

                    <div className="bg-emerald-50 border border-emerald-200 p-2 rounded-lg max-w-[85%] ml-auto space-y-1">
                      <div className="flex justify-between text-[10px] text-emerald-800 font-bold">
                        <span>Invoice #INV-2710</span>
                        <span>₹ 10,599</span>
                      </div>
                      <div className="flex gap-1 text-[9px]">
                        <span className="bg-white px-1.5 py-0.5 rounded border border-emerald-300 text-emerald-700 font-mono">
                          Invoice_2710.pdf
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <input
                      type="text"
                      readOnly
                      value="Type a message..."
                      className="flex-1 text-[10px] bg-slate-50 px-2 py-1 rounded border border-slate-200 text-slate-400 outline-none"
                    />
                    <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center text-[10px] font-bold">
                      ➔
                    </div>
                  </div>
                </div>
              </div>

              {/* Mobile Phone Mockup Overlay */}
              <div className="absolute -left-2 -bottom-2 w-36 bg-slate-900 rounded-2xl p-1.5 shadow-2xl border-2 border-slate-700 transform -rotate-3">
                <div className="bg-emerald-600 text-white p-2 rounded-xl text-[9px] space-y-1">
                  <div className="font-bold flex justify-between">
                    <span>Sumit Enterprises</span>
                    <span>10:45 AM</span>
                  </div>
                  <div className="bg-white text-slate-800 p-1.5 rounded text-[8.5px]">
                    Invoice #2710 attached. Amount: ₹10,599/-
                  </div>
                </div>
              </div>
            </div>

            {/* Description Text */}
            <div className="text-center space-y-2">
              <h2 className="text-lg font-bold text-slate-800">
                WhatsApp as Usual
              </h2>
              <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                Keep using WhatsApp's core features just fetch and chat with
                your business contacts, no new app needed.
              </p>
            </div>
          </div>

          {/* Carousel Dots */}
          <div className="flex items-center gap-2 pt-4">
            <button
              onClick={() => setCurrentSlide(0)}
              className={`w-2 h-2 rounded-full transition-all ${
                currentSlide === 0 ? "w-5 bg-sky-500" : "bg-sky-200"
              }`}
            ></button>
            <button
              onClick={() => setCurrentSlide(1)}
              className={`w-2 h-2 rounded-full transition-all ${
                currentSlide === 1 ? "w-5 bg-sky-500" : "bg-sky-200"
              }`}
            ></button>
            <button
              onClick={() => setCurrentSlide(2)}
              className={`w-2 h-2 rounded-full transition-all ${
                currentSlide === 2 ? "w-5 bg-sky-500" : "bg-sky-200"
              }`}
            ></button>
          </div>
        </div>

        {/* Right Panel - WhatsApp QR Code Scanner */}
        <div className="w-1/2 bg-white flex flex-col items-center justify-center p-8 space-y-8">
          <div className="text-center space-y-6 max-w-sm w-full">
            <h2 className="text-base font-bold text-slate-800">
              Scan this QR code
            </h2>

            {/* Real WhatsApp QR Code Graphic */}
            <div className="relative inline-block bg-white p-4 rounded-2xl shadow-xl border border-slate-200">
              <img
                src={NonBlurQr}
                alt="WhatsApp QR Code"
                className={`w-56 h-56 ${termsAccepted ? "blur-none" : "blur-sm"}`}
              />
              {!termsAccepted && (
                <div className="absolute inset-0 bg-white/70 flex items-center justify-center rounded-2xl">
                  <span className="text-xs text-slate-500">
                    Accept terms to view QR
                  </span>
                </div>
              )}
            </div>

            {/* Step-by-Step Instructions */}
            <div className="space-y-3 text-left text-xs text-slate-600 pt-2">
              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full border border-slate-300 text-slate-500 font-semibold flex items-center justify-center shrink-0 text-[11px]">
                  1
                </span>
                <p>
                  Open WhatsApp on your mobile,{" "}
                  <strong className="text-slate-800">
                    "tap on{" "}
                    <MoreVertical className="w-3.5 h-3.5 inline text-slate-700" />{" "}
                    icon"
                  </strong>
                </p>
              </div>

              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full border border-slate-300 text-slate-500 font-semibold flex items-center justify-center shrink-0 text-[11px]">
                  2
                </span>
                <p>
                  Tap{" "}
                  <strong className="text-slate-800">"Linked devices"</strong>{" "}
                  to open the QR scanner
                </p>
              </div>

              <div className="flex items-start gap-3">
                <span className="w-5 h-5 rounded-full border border-slate-300 text-slate-500 font-semibold flex items-center justify-center shrink-0 text-[11px]">
                  3
                </span>
                <p>
                  <strong className="text-slate-800">"Scan the QR code"</strong>{" "}
                  on the right side using your phone
                </p>
              </div>
            </div>

            {/* Terms Checkbox */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-center gap-2">
              <button
                onClick={() => setTermsAccepted(!termsAccepted)}
                className="text-sky-600 transition cursor-pointer"
              >
                {termsAccepted ? (
                  <CheckSquare className="w-4 h-4 fill-sky-600 text-white" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400" />
                )}
              </button>
              <span className="text-[11px] text-slate-600">
                Proceed with{" "}
                <button className="text-sky-600 font-semibold hover:underline">
                  Standard Usage Terms
                </button>
              </span>
            </div>
          </div>
        </div>
      </div>

      {youtubeVideoVisible && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 ">
          <div className="relative bg-white w-full max-w-3xl rounded-lg shadow-lg p-4">
            <div className="flex items-center justify-between border-b border-slate-200">
              <h1 className="p-1 w-[95%] text-center font-bold">Now communicate directly with your customers over Whatsapp</h1>
              <button
              onClick={() => setYoutubeVideoVisible(false)}
              className="px-3 text-black text-2xl font-bold z-10 hover:text-white hover:bg-red-600 transition rounded"
              // className="absolute p-3 top-2 right-2 text-black text-lg font-bold z-10"
            >
              ✕
            </button>
            </div>
            
            <div className=" h-100 bg-white rounded-lg overflow-hidden p-5">
              <iframe
                src="https://www.youtube.com/embed/E9_Fah9TQcs?si=ooKnFhjl8zDWZaJ1"
                title="YouTube video player"
                frameborder="0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                referrerpolicy="strict-origin-when-cross-origin"
                className="w-full h-full"
              ></iframe>
            </div>
            <h3 className="text-gray-800 z-60 text-center font-semibold">What you will get</h3>
            <ul className="list-none text-center list-inside text-gray-700 z-60 text-sm font-light">
              <li>Send personalised messages to your customers</li>
              <li>Increase your business Gross Merchandise Value</li>
              <li>Get orders from repeat customers</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}