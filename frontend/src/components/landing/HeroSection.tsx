import React from 'react';
import { ArrowRight } from '../ui/icons';
import Button from '../ui/Button';

interface HeroSectionProps {
  onJoinStudent: () => void;
  onRegisterNgo: () => void;
}

export default function HeroSection({
  onJoinStudent,
  onRegisterNgo,
}: HeroSectionProps) {
  return (
    <section
      id="home"
      className="relative min-h-screen pt-28 pb-12 md:pt-32 md:pb-16 overflow-hidden bg-[#FAF9F6] flex items-center"
    >
      {/* Subtle organic background glow in Warm Sand and Muted Teal */}
      <div
        className="absolute top-16 left-1/2 -translate-x-1/2 w-[1000px] h-[500px] bg-gradient-to-b from-[#EDD7AE]/25 via-[#70A1A8]/10 to-transparent blur-3xl pointer-events-none -z-10"
        aria-hidden="true"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
          
          {/* Left Column: Core Value Proposition */}
          <div className="lg:col-span-7 flex flex-col items-start text-left">

            {/* Main Headline */}
            <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-extrabold text-[#14334A] leading-[1.12] tracking-tight">
              Turn Your Skills Into Real-World Impact
            </h1>

            {/* Supporting Text */}
            <p className="mt-6 text-lg sm:text-xl text-[#64748B] leading-relaxed max-w-2xl font-normal">
              Connect with verified community organizations, collaborate with professionals, and build solutions that make a difference.
            </p>

            {/* Dual Calls to Action */}
            <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 w-full sm:w-auto">
              <Button
                variant="primary"
                size="lg"
                onClick={onJoinStudent}
                rightIcon={<ArrowRight className="w-4 h-4 ml-1" />}
                className="justify-center"
              >
                Join as a Professional
              </Button>

              <Button
                variant="secondary"
                size="lg"
                onClick={onRegisterNgo}
                className="justify-center"
              >
                Register an NPO
              </Button>
            </div>

          </div>

          {/* Right Column: Clean Text-Based Platform Summary */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl bg-white border border-[#E5E7EB] p-6 sm:p-8 shadow-[0_8px_30px_rgba(20,51,74,0.06)] space-y-5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#70A1A8]">
                How Collaboration Works
              </div>
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-[#FAF9F6] border border-[#E5E7EB]">
                  <h2 className="text-sm font-bold text-[#14334A]">1. Organizations Share Real Challenges</h2>
                  <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                    Verified community organizations publish plain-language problem statements with clear target timelines.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#FAF9F6] border border-[#E5E7EB]">
                  <h2 className="text-sm font-bold text-[#14334A]">2. Professionals Apply &amp; Form Squads</h2>
                  <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                    Skilled professionals discover relevant projects, introduce themselves, and join approved project teams.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#FAF9F6] border border-[#E5E7EB]">
                  <h2 className="text-sm font-bold text-[#14334A]">3. Private Workspaces Track Delivery</h2>
                  <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                    Teams coordinate tasks, share deliverables securely, and log daily progress in dedicated workspaces.
                  </p>
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}
