/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { DinnerProvider, useDinner } from './context/DinnerContext';
import { CabinetHeader } from './components/CabinetHeader';
import { ArcadeNavBar } from './components/ArcadeNavBar';
import { MachineView } from './components/views/MachineView';
import { TakeawayView } from './components/views/TakeawayView';
import { PantryView } from './components/views/PantryView';
import { VotingView } from './components/views/VotingView';
import { ScorecardView } from './components/views/ScorecardView';
import { MoreView } from './components/views/MoreView';
import { HomeView } from './components/views/HomeView';
import { DealsView } from './components/views/DealsView';
import { OccasionView } from './components/views/OccasionView';
import { UpdateNotice } from './components/InstallUpdate';
import { MilestoneToast } from './components/MilestoneToast';
import { DinnerSteps, InProgressBanner, useDinnerStage } from './components/DinnerSteps';
import { ProfileSyncModal } from './components/ProfileSyncModal';
import { RulesModal } from './components/RulesModal';
import { WelcomeSheet } from './components/WelcomeSheet';
import { JoinSheet, JoinedBanner, LiveVoteBanner } from './components/LiveVote';
import { VoteNewsBanner } from './components/VoteNotifications';
import { FamilySheet } from './components/FamilySheet';
import { ProUpgradeModal } from './components/ProUpgradeModal';
import { PrivacyModal } from './components/PrivacyModal';
import { OwnerStatsModal } from './components/OwnerStatsModal';
import { CupboardSheet } from './components/CupboardSheet';
import { MealKitDealsCard } from './components/DealsStrip';
import { QuickJumpSheet } from './components/QuickJumpSheet';
import { resolveMealPhoto } from './data/photos';
import { Card, FreshDot, Sheet, Switch, cx } from './components/ui';
import { ArrowRight, Check, CheckCircle2, ChevronLeft, Clock, Flame } from 'lucide-react';
import { showBottomNavigation, showGlobalStatusChrome, showTonightPanel } from './utils/appShell';
import { shouldShowWelcomeSheet, viewLabel } from './utils/navigation';

/** Desktop companion column: editorial "Tonight at a Glance" kitchen board. */
const TonightPanel: React.FC = () => {
  const {
    setActiveView,
    pantry,
    agreedMeal,
    proposedMeal,
    reverseTimers,
    targetEatingTime,
    householdMembers,
    clearoutActive,
    setClearoutActive,
    tonight,
    householdCode,
  } = useDinner();

  const redItems = pantry.filter((p) => p.freshness === 'red');
  const nextStep = reverseTimers.find((s) => !s.done);
  const featured = agreedMeal || proposedMeal;
  const featuredResolved = featured ? resolveMealPhoto(featured) : undefined;
  const featuredPhoto = featuredResolved?.url;

  return (
    <aside aria-label="Tonight at a glance" className="hidden lg:block w-[340px] shrink-0">
      <div className="sticky top-0 space-y-4 py-6">
        <p className="eyebrow px-1">Tonight in the kitchen</p>

        <Card className="overflow-hidden">
          {featuredPhoto && featuredResolved && (
            <div className="relative aspect-[16/9] w-full overflow-hidden bg-sunk">
              <img
                src={featuredPhoto}
                alt=""
                onError={(e) => {
                  if (!e.currentTarget.src.endsWith(featuredResolved.fallbackUrl)) {
                    e.currentTarget.src = featuredResolved.fallbackUrl;
                  }
                }}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />
              <span className="absolute bottom-2.5 left-3 inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[11.5px] font-semibold text-white backdrop-blur-xs">
                <Clock className="h-3 w-3" /> Dinner at {targetEatingTime}
              </span>
            </div>
          )}
          <div className="p-4">
            {!featuredPhoto && <p className="text-[13px] font-medium text-ink-2">Dinner at {targetEatingTime}</p>}
            {agreedMeal ? (
              <>
                <p className="mt-0.5 font-display text-[20px] font-semibold leading-snug">{agreedMeal.title}</p>
                <div className="mt-3 rounded-xl border border-line/70 bg-sunk/80 p-3">
                  {nextStep ? (
                    <>
                      <p className="eyebrow text-tomato">Next · {nextStep.timeString}</p>
                      <p className="mt-0.5 text-[14px] font-medium text-ink">{nextStep.label}</p>
                    </>
                  ) : (
                    <p className="flex items-center gap-1.5 text-[14px] font-medium text-sage">
                      <Check className="h-4 w-4" /> Every step done. Time to eat.
                    </p>
                  )}
                </div>
                <button
                  onClick={() => setActiveView(3)}
                  className="mt-3 inline-flex items-center gap-1 text-[14px] font-semibold text-tomato hover:underline"
                >
                  Open cooking timeline <ArrowRight className="h-4 w-4" />
                </button>
              </>
            ) : proposedMeal ? (
              <>
                <p className="eyebrow text-saffron">
                  {tonight?.status === 'open' && tonight.meal?.id === proposedMeal.id ? 'Family vote open' : householdCode ? 'Not sent to the family yet' : 'Voting on this phone'}
                </p>
                <p className="mt-0.5 font-display text-[20px] font-semibold leading-snug">{proposedMeal.title}</p>
                <button
                  onClick={() => setActiveView(3)}
                  className="mt-3 inline-flex items-center gap-1 text-[14px] font-semibold text-tomato hover:underline"
                >
                  Open the vote <ArrowRight className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                <p className="mt-1 font-display text-[20px] font-semibold leading-snug">Nothing decided yet</p>
                <p className="mt-1 text-[14px] text-ink-2">Spin the reel, then put tonight’s contender to the household.</p>
              </>
            )}
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-[15px] font-semibold">
              <Flame className="h-4 w-4 text-tomato" /> Use these up
            </p>
            <span className="rounded-full bg-sunk px-2.5 py-0.5 text-[12px] font-semibold text-ink-2 tabular-nums">
              {redItems.length}
            </span>
          </div>
          {redItems.length > 0 ? (
            <>
              <ul className="mt-2.5 divide-y divide-line">
                {redItems.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 py-2 text-[14px]">
                    <span className="flex min-w-0 items-center gap-2">
                      <FreshDot level="red" />
                      <span className="truncate font-medium">{item.name}</span>
                    </span>
                    <span className="shrink-0 text-[12.5px] text-ink-3">{item.quantity}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-2 border-t border-line pt-3">
                <Switch
                  id="aside-clearout"
                  checked={clearoutActive}
                  onChange={(v) => {
                    setClearoutActive(v);
                    setActiveView(0);
                  }}
                  label="Favour these when spinning"
                  description="Dishes that rescue them become 4.5× likelier"
                />
              </div>
            </>
          ) : (
            <p className="mt-2 text-[14px] text-ink-2">Nothing in the fridge urgently needs rescuing tonight.</p>
          )}
        </Card>

        <Card className="p-4">
          <p className="text-[15px] font-semibold">Vetoes left this week</p>
          <ul className="mt-2.5 space-y-2">
            {householdMembers.map((m) => (
              <li key={m.id} className="flex items-center justify-between text-[14px]">
                <span className="flex items-center gap-2 font-medium">
                  <span aria-hidden="true" className="text-[16px] leading-none">{m.avatar || '🍽️'}</span>
                  {m.name}
                </span>
                <span className="flex gap-1.5" aria-label={`${m.vetoTokensRemaining} of 3 vetoes left`}>
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className={cx(
                        'h-2.5 w-2.5 rounded-full transition-colors',
                        i < m.vetoTokensRemaining ? 'bg-brass ring-1 ring-brass/40' : 'border border-line-strong'
                      )}
                    />
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <div className="px-1 text-[12.5px] text-ink-3">
          <span className="font-semibold text-ink-2">Shortcuts</span> · <kbd className="rounded bg-sunk px-1.5 py-0.5 text-[11px]">⌘K</kbd> jump ·{' '}
          <kbd className="rounded bg-sunk px-1.5 py-0.5 text-[11px]">Space</kbd> spin ·{' '}
          <kbd className="rounded bg-sunk px-1.5 py-0.5 text-[11px]">N</kbd> nudge ·{' '}
          <kbd className="rounded bg-sunk px-1.5 py-0.5 text-[11px]">1–4</kbd> hold ·{' '}
          <kbd className="rounded bg-sunk px-1.5 py-0.5 text-[11px]">M</kbd> sound
        </div>
      </div>
    </aside>
  );
};

/** Context-aware back pill for secondary views (Takeaway, History): returns where the user actually came from. */
const BackButton: React.FC<{ fallbackView?: number }> = ({ fallbackView = 7 }) => {
  const { activeView, previousView, goBack } = useDinner();
  const target = previousView !== null && previousView !== activeView ? previousView : fallbackView;
  return (
    <button
      onClick={() => goBack(fallbackView)}
      className="editorial-card mb-3 inline-flex h-10 items-center gap-1 rounded-full border border-line bg-card pr-4 pl-2 text-[14px] font-semibold text-ink hover:border-line-strong"
    >
      <ChevronLeft className="h-5 w-5" /> Back to {viewLabel(target)}
    </button>
  );
};

const MainCabinet: React.FC = () => {
  const { activeView, onboarded } = useDinner();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isRulesOpen, setIsRulesOpen] = useState(false);
  const [isFamilyOpen, setIsFamilyOpen] = useState(false);
  const [isProOpen, setIsProOpen] = useState(false);
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);
  const [isOwnerStatsOpen, setIsOwnerStatsOpen] = useState(
    () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('owner') === '1'
  );
  const [isQuickJumpOpen, setIsQuickJumpOpen] = useState(false);
  const [isChefOpen, setIsChefOpen] = useState(false);
  const [isBoxesOpen, setIsBoxesOpen] = useState(false);

  const stage = useDinnerStage();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeView, stage]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsQuickJumpOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="min-h-screen text-ink lg:flex lg:justify-center lg:gap-10 lg:px-8">
      <div className="mx-auto flex min-h-screen w-full max-w-[540px] flex-col lg:mx-0 lg:border-x lg:border-line/70 lg:bg-paper/40">
        <CabinetHeader
          onOpenRules={() => setIsRulesOpen(true)}
          onOpenQuickJump={() => setIsQuickJumpOpen(true)}
        />

        <main id="main" className="flex-1 px-4 pt-5 pb-8">
          {showGlobalStatusChrome(activeView) && (
            <>
              <UpdateNotice />
              <MilestoneToast />
              <JoinedBanner />
              <LiveVoteBanner />
              <VoteNewsBanner />
            </>
          )}
          <div key={activeView} className="fade-up">
            {activeView === 8 && (
              <HomeView
                onOpenChef={() => setIsChefOpen(true)}
                onOpenBoxes={() => setIsBoxesOpen(true)}
              />
            )}
            {(activeView === 0 || activeView === 3) && (
              <div className="space-y-4">
                <DinnerSteps />
                <InProgressBanner />
                {activeView === 0 ? <MachineView onOpenFamily={() => setIsFamilyOpen(true)} /> : <VotingView />}
              </div>
            )}
            {activeView === 1 && (
              <>
                <BackButton fallbackView={7} />
                <TakeawayView onOpenFamily={() => setIsFamilyOpen(true)} />
              </>
            )}
            {activeView === 2 && <PantryView scope="fridge" />}
            {activeView === 4 && (
              <>
                <BackButton fallbackView={7} />
                <ScorecardView />
              </>
            )}
            {activeView === 5 && <PantryView scope="recipes" />}
            {activeView === 6 && <PantryView scope="shop" />}
            {activeView === 7 && (
              <MoreView
                onOpenProfile={() => setIsProfileOpen(true)}
                onOpenRules={() => setIsRulesOpen(true)}
                onOpenFamily={() => setIsFamilyOpen(true)}
                onOpenPro={() => setIsProOpen(true)}
                onOpenPrivacy={() => setIsPrivacyOpen(true)}
                onOpenChef={() => setIsChefOpen(true)}
                onOpenBoxes={() => setIsBoxesOpen(true)}
                onOpenOwnerStats={() => setIsOwnerStatsOpen(true)}
              />
            )}
            {activeView === 9 && (
              <>
                <BackButton fallbackView={7} />
                <DealsView />
              </>
            )}
            {activeView === 10 && (
              <>
                <BackButton fallbackView={8} />
                <OccasionView occasionId="christmas" />
              </>
            )}
          </div>
        </main>

        {showBottomNavigation(activeView) && <ArcadeNavBar />}
      </div>

      {showTonightPanel(activeView) && <TonightPanel />}

      <QuickJumpSheet
        isOpen={isQuickJumpOpen}
        onClose={() => setIsQuickJumpOpen(false)}
        onOpenChef={() => setIsChefOpen(true)}
        onOpenBoxes={() => setIsBoxesOpen(true)}
        onOpenFamily={() => setIsFamilyOpen(true)}
      />
      <CupboardSheet isOpen={isChefOpen} onClose={() => setIsChefOpen(false)} />
      <Sheet
        isOpen={isBoxesOpen}
        onClose={() => setIsBoxesOpen(false)}
        title="Recipe boxes"
        subtitle="Compare current UK meal-kit offers without hunting through the app."
        labelledBy="app-recipe-boxes-title"
      >
        <div className="space-y-3">
          <div className="flex items-start gap-2 rounded-2xl border border-sage/25 bg-sage-soft/55 p-3 text-[13px] text-ink-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sage" aria-hidden="true" />
            <p>Choose a box when you want the planning and ingredients handled for you.</p>
          </div>
          <MealKitDealsCard />
        </div>
      </Sheet>
      <ProfileSyncModal isOpen={isProfileOpen} onClose={() => setIsProfileOpen(false)} />
      <FamilySheet isOpen={isFamilyOpen} onClose={() => setIsFamilyOpen(false)} />
      <ProUpgradeModal
        isOpen={isProOpen}
        onClose={() => setIsProOpen(false)}
        onOpenFamily={() => setIsFamilyOpen(true)}
      />
      <PrivacyModal isOpen={isPrivacyOpen} onClose={() => setIsPrivacyOpen(false)} />
      <OwnerStatsModal isOpen={isOwnerStatsOpen} onClose={() => setIsOwnerStatsOpen(false)} />
      <RulesModal isOpen={isRulesOpen} onClose={() => setIsRulesOpen(false)} />
      {shouldShowWelcomeSheet(activeView, onboarded) && <WelcomeSheet />}
      <JoinSheet />
    </div>
  );
};

export default function App() {
  return (
    <DinnerProvider>
      <MainCabinet />
    </DinnerProvider>
  );
}
