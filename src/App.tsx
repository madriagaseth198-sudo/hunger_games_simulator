import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameView } from './components/GameView';
import { SetupView } from './components/SetupView';
import { TributeModal } from './components/TributeModal';
import {
  advancePhase,
  advanceSingleEvent,
  calculateAutoDelayMs,
  createInitialGameState,
  DEFAULT_CONFIG,
  formAlliance,
  getAliveTributes,
  killSelectedTributes,
  leaveAlliances,
  sanitizeSavedRosters,
  toggleSelection,
  triggerGamemakerEvent,
} from './game/engine';
import { flushSoundQueue, setMuted as setSoundMuted } from './game/sound';
import {
  GamemakerKind,
  GameConfig,
  GameState,
  RosterEntry,
  SavedRosterData,
  SpotName,
} from './game/types';

const STORAGE_KEY = 'hg_rosters';

function loadSavedRosters(): Record<string, SavedRosterData> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return sanitizeSavedRosters(JSON.parse(raw));
  } catch {
    return {};
  }
}

function persistSavedRosters(data: Record<string, SavedRosterData>): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export default function App() {
  const [config, setConfig] = useState<GameConfig>({ ...DEFAULT_CONFIG });
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [locationImages, setLocationImages] = useState<Partial<Record<SpotName, string>>>({});
  const [savedRosters, setSavedRosters] = useState<Record<string, SavedRosterData>>(() =>
    loadSavedRosters(),
  );
  const [setupError, setSetupError] = useState('');
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [inspectedId, setInspectedId] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);

  // Auto mode state
  const [autoOn, setAutoOn] = useState(false);
  const [autoMinutes, setAutoMinutes] = useState(5);
  const [autoRemainingSec, setAutoRemainingSec] = useState<number | null>(null);
  const autoTimerRef = useRef<number | null>(null);
  const autoClockRef = useRef<number | null>(null);
  const autoEndRef = useRef(0);
  const autoTicksRef = useRef(0);
  const autoDeathsStartRef = useRef(0);
  const gameStateRef = useRef<GameState | null>(null);
  gameStateRef.current = gameState;

  const stopAuto = useCallback(() => {
    setAutoOn(false);
    setAutoRemainingSec(null);
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    if (autoClockRef.current !== null) {
      window.clearInterval(autoClockRef.current);
      autoClockRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopAuto();
  }, [stopAuto]);

  useEffect(() => {
    if (!gameState) document.body.dataset.state = 'title';
    else if (gameState.over) document.body.dataset.state = 'gameover';
    else document.body.dataset.state = 'playing';
  }, [gameState]);

  const commitState = useCallback(
    (next: GameState) => {
      if (next.soundQueue.length > 0) {
        flushSoundQueue(next.soundQueue);
      }
      if (next.over) {
        stopAuto();
      }
      setGameState(next);
    },
    [stopAuto],
  );

  const startGames = useCallback(
    (overrideRoster?: RosterEntry[], overrideConfig?: GameConfig) => {
      stopAuto();
      const targetRoster = overrideRoster ?? roster;
      const targetConfig = overrideConfig ?? config;
      const result = createInitialGameState(targetRoster, targetConfig);
      if (!result.state || result.error) {
        setSetupError(result.error || 'Could not start the simulation. Check your settings.');
        return;
      }
      setSetupError('');
      setInspectedId(null);
      setGameState(result.state);
    },
    [roster, config, stopAuto],
  );

  // Support ?autostart=1 for fast verification & direct play
  const autoStartedRef = useRef(false);
  useEffect(() => {
    if (autoStartedRef.current) return;
    if (typeof window !== 'undefined' && window.location.search.includes('autostart=1')) {
      autoStartedRef.current = true;
      startGames([], { ...DEFAULT_CONFIG });
    }
  }, [startGames]);

  const scheduleNextAutoTick = useCallback(() => {
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
    }
    const current = gameStateRef.current;
    if (!current || current.over) {
      stopAuto();
      return;
    }
    const aliveCount = getAliveTributes(current).length;
    const delay = calculateAutoDelayMs(
      autoEndRef.current - Date.now(),
      current.tributes.length,
      aliveCount,
      autoDeathsStartRef.current,
      autoTicksRef.current,
    );
    autoTimerRef.current = window.setTimeout(() => {
      const latest = gameStateRef.current;
      if (!latest || latest.over) {
        stopAuto();
        return;
      }
      autoTicksRef.current++;
      const next = advanceSingleEvent(latest);
      if (next.soundQueue.length > 0) flushSoundQueue(next.soundQueue);
      gameStateRef.current = next;
      setGameState(next);
      if (next.over) {
        stopAuto();
      } else {
        scheduleNextAutoTick();
      }
    }, delay);
  }, [stopAuto]);

  const handleToggleAuto = useCallback(() => {
    if (autoOn) {
      stopAuto();
      return;
    }
    const current = gameStateRef.current;
    if (!current || current.over) return;

    const clampedMin = Math.min(10, Math.max(2, autoMinutes || 5));
    autoTicksRef.current = 0;
    autoDeathsStartRef.current = current.tributes.length - getAliveTributes(current).length;
    autoEndRef.current = Date.now() + clampedMin * 60000;
    setAutoOn(true);
    setAutoRemainingSec(clampedMin * 60);

    autoClockRef.current = window.setInterval(() => {
      const sec = Math.max(0, Math.round((autoEndRef.current - Date.now()) / 1000));
      setAutoRemainingSec(sec);
    }, 1000);

    scheduleNextAutoTick();
  }, [autoOn, autoMinutes, scheduleNextAutoTick, stopAuto]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      setSoundMuted(next);
      return next;
    });
  }, []);

  const handleConfigChange = useCallback((patch: Partial<GameConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleLocationImageChange = useCallback((spot: SpotName, dataUrl: string | null) => {
    setLocationImages((prev) => {
      const next = { ...prev };
      if (dataUrl) next[spot] = dataUrl;
      else delete next[spot];
      return next;
    });
  }, []);

  const handleSaveRoster = useCallback(
    (rawName: string): { ok: boolean; message: string } => {
      if (roster.length === 0) {
        return { ok: false, message: 'Add or upload some tributes first.' };
      }
      const cleanName = rawName.trim() || `Roster ${Object.keys(savedRosters).length + 1}`;
      const next: Record<string, SavedRosterData> = {
        ...savedRosters,
        [cleanName]: {
          entries: roster.map((r) => ({ ...r })),
          numDistricts: config.numDistricts,
          perDistrict: config.perDistrict,
        },
      };
      if (!persistSavedRosters(next)) {
        return { ok: false, message: 'Could not save (browser storage is full or blocked).' };
      }
      setSavedRosters(next);
      return { ok: true, message: `Saved "${cleanName}".` };
    },
    [roster, savedRosters, config.numDistricts, config.perDistrict],
  );

  const handleLoadRoster = useCallback(
    (name: string, append: boolean) => {
      const saved = savedRosters[name];
      if (!saved || !saved.entries) return;
      const cloned = saved.entries.map((entry, idx) => ({
        ...entry,
        id: `${entry.id}-${Date.now()}-${idx}`,
      }));
      if (append) {
        setRoster((prev) => [...prev, ...cloned]);
      } else {
        setRoster(cloned);
        setConfig((prev) => ({
          ...prev,
          volunteerIndex: -1,
          numDistricts: saved.numDistricts ?? prev.numDistricts,
          perDistrict: saved.perDistrict ?? prev.perDistrict,
        }));
      }
    },
    [savedRosters],
  );

  const handleDeleteRoster = useCallback(
    (name: string) => {
      const next = { ...savedRosters };
      delete next[name];
      persistSavedRosters(next);
      setSavedRosters(next);
    },
    [savedRosters],
  );

  const handleNewGame = useCallback(() => {
    stopAuto();
    setInspectedId(null);
    setGameState(null);
  }, [stopAuto]);

  if (!gameState) {
    return (
      <SetupView
        config={config}
        roster={roster}
        locationImages={locationImages}
        savedRosters={savedRosters}
        errorMessage={setupError}
        onConfigChange={handleConfigChange}
        onRosterChange={setRoster}
        onLocationImageChange={handleLocationImageChange}
        onSaveRoster={handleSaveRoster}
        onLoadRoster={handleLoadRoster}
        onDeleteRoster={handleDeleteRoster}
        onStart={() => startGames()}
      />
    );
  }

  return (
    <>
      <GameView
        state={gameState}
        autoOn={autoOn}
        autoMinutes={autoMinutes}
        autoRemainingSec={autoRemainingSec}
        muted={muted}
        onNextPhase={() => commitState(advancePhase(gameState))}
        onToggleAuto={handleToggleAuto}
        onAutoMinutesChange={setAutoMinutes}
        onToggleMute={handleToggleMute}
        onPlayAgain={() => startGames()}
        onNewGame={handleNewGame}
        onToggleSelect={(id, checked) => setGameState(toggleSelection(gameState, id, checked))}
        onClearSelection={() => setGameState({ ...gameState, selectedIds: [] })}
        onInspectTribute={setInspectedId}
        onFormAlliance={() => commitState(formAlliance(gameState))}
        onLeaveAlliances={() => commitState(leaveAlliances(gameState))}
        onKillSelected={(code) => commitState(killSelectedTributes(gameState, code))}
        onGamemakerEvent={(kind: GamemakerKind) =>
          commitState(triggerGamemakerEvent(gameState, kind))
        }
      />
      {inspectedId !== null && (
        <TributeModal
          state={gameState}
          tributeId={inspectedId}
          locationImages={locationImages}
          onClose={() => setInspectedId(null)}
          onSelectTribute={setInspectedId}
        />
      )}
    </>
  );
}
