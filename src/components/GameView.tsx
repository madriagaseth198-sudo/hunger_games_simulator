import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getActiveAlliances, getAliveTributes, getKillOptions } from '../game/engine';
import { GamemakerKind, GameState, ViewMode, VisibleFields } from '../game/types';

interface GameViewProps {
  state: GameState;
  autoOn: boolean;
  autoMinutes: number;
  autoRemainingSec: number | null;
  muted: boolean;
  onNextPhase: () => void;
  onToggleAuto: () => void;
  onAutoMinutesChange: (mins: number) => void;
  onToggleMute: () => void;
  onPlayAgain: () => void;
  onNewGame: () => void;
  onToggleSelect: (tributeId: number, checked: boolean) => void;
  onClearSelection: () => void;
  onInspectTribute: (tributeId: number) => void;
  onFormAlliance: () => void;
  onLeaveAlliances: () => void;
  onKillSelected: (killCode: string) => void;
  onGamemakerEvent: (kind: GamemakerKind) => void;
}

export function GameView({
  state,
  autoOn,
  autoMinutes,
  autoRemainingSec,
  muted,
  onNextPhase,
  onToggleAuto,
  onAutoMinutesChange,
  onToggleMute,
  onPlayAgain,
  onNewGame,
  onToggleSelect,
  onClearSelection,
  onInspectTribute,
  onFormAlliance,
  onLeaveAlliances,
  onKillSelected,
  onGamemakerEvent,
}: GameViewProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('u');
  const [visible, setVisible] = useState<VisibleFields>({
    name: true,
    district: true,
    personality: true,
    status: true,
  });
  const [killCode, setKillCode] = useState('r');
  const [gmKind, setGmKind] = useState<GamemakerKind>('dis');
  const logRef = useRef<HTMLDivElement | null>(null);

  const killOptions = useMemo(() => getKillOptions(), []);
  const aliveCount = getAliveTributes(state).length;
  const activeAlliances = getActiveAlliances(state);
  const selectedSet = useMemo(() => new Set(state.selectedIds), [state.selectedIds]);

  useEffect(() => {
    const el = logRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [state.events.length]);

  const timerText =
    autoRemainingSec !== null
      ? `${Math.floor(autoRemainingSec / 60)}:${String(autoRemainingSec % 60).padStart(2, '0')} left`
      : '';

  return (
    <main className="mx-auto max-w-[1040px] px-3 py-3">
      <h1 className="text-2xl font-bold mb-2">Hunger Games Simulator</h1>

      <div className="hg-box flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <span className="font-bold mr-1" data-testid="phase-label">
          {state.currentPhase}
        </span>
        <span aria-hidden="true">|</span>
        <span className="tabular-nums mr-2" data-testid="alive-count">
          Alive: <strong>{aliveCount} / {state.tributes.length}</strong>
        </span>

        <button
          type="button"
          className="hg-btn hg-btn-primary !py-1 !px-3"
          onClick={onNextPhase}
          disabled={state.over}
        >
          Next phase
        </button>
        <button
          type="button"
          className="hg-btn"
          onClick={onToggleAuto}
          disabled={state.over && !autoOn}
        >
          Auto: {autoOn ? 'on' : 'off'}
        </button>

        <label htmlFor="auto-minutes" className="inline-flex items-center gap-1 text-sm">
          <span>Game length</span>
          <input
            id="auto-minutes"
            type="number"
            min={2}
            max={10}
            value={autoMinutes}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) {
                onAutoMinutesChange(Math.min(10, Math.max(2, Math.floor(v))));
              }
            }}
            className="hg-input w-[54px] tabular-nums"
          />
          <span>min</span>
        </label>

        {timerText && (
          <span className="text-sm hg-muted tabular-nums" data-testid="auto-timer">
            {timerText}
          </span>
        )}

        <button type="button" className="hg-btn" onClick={onToggleMute}>
          Sound: {muted ? 'off' : 'on'}
        </button>

        {state.over && (
          <button type="button" className="hg-btn hg-btn-primary !py-1 !px-3" onClick={onPlayAgain}>
            Play again
          </button>
        )}

        <button type="button" className="hg-btn" onClick={onNewGame}>
          New game
        </button>
      </div>

      <div className="flex flex-col md:flex-row gap-3 items-start">
        <section className="w-full md:flex-1 min-w-0" aria-label="Event log">
          <div
            ref={logRef}
            data-testid="event-log"
            className="hg-box !my-0 h-[440px] md:h-[560px] overflow-y-auto"
          >
            {state.events.map((ev) => {
              if (ev.kind === 'phase') {
                return (
                  <h2
                    key={ev.id}
                    className="text-lg font-bold mt-3 mb-1 pt-2 border-t border-[#bbbbbb] first:mt-0 first:pt-0 first:border-t-0"
                  >
                    {ev.text}
                  </h2>
                );
              }

              const rowClass =
                ev.kind === 'death'
                  ? 'hg-death'
                  : ev.kind === 'gm'
                    ? 'hg-gm'
                    : '';

              return (
                <div
                  key={ev.id}
                  className={`py-1.5 border-b border-[#d4d4d4] last:border-b-0 flex flex-wrap items-center gap-1.5 ${rowClass}`}
                >
                  {ev.badge && (
                    <span
                      className={`hg-badge ${
                        ev.kind === 'death' ? 'hg-badge-death' : ''
                      }`}
                    >
                      {ev.badge}
                    </span>
                  )}

                  {ev.tributeIds.map((id) => {
                    const t = state.tributes[id];
                    if (!t) return null;
                    return (
                      <button
                        key={`${ev.id}-${id}`}
                        type="button"
                        aria-label={`View details for ${t.name}`}
                        title={`View details for ${t.name}`}
                        onClick={() => onInspectTribute(t.id)}
                        className="p-0 border border-[#bbbbbb] bg-transparent cursor-pointer shrink-0 leading-none"
                      >
                        <img
                          src={t.img}
                          alt={t.name}
                          referrerPolicy="no-referrer"
                          className="w-[36px] h-[36px] object-cover block"
                        />
                      </button>
                    );
                  })}

                  <span className="flex-1 min-w-[160px]">
                    {ev.text}
                    {ev.spot && (
                      <small className="hg-muted ml-1.5">[{ev.spot}]</small>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
          <small className="hg-muted block mt-1">
            Click any tribute icon in the log or list for details.
          </small>
        </section>

        <aside className="w-full md:flex-1 min-w-0 space-y-2.5">
          <div className="hg-box !my-0">
            <div className="mb-1.5">
              <strong>Tributes</strong>{' '}
              <small className="hg-muted">(tick to select, click picture for details)</small>
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs mb-2">
              <label htmlFor="tribute-view" className="inline-flex items-center gap-1 whitespace-nowrap">
                <span>View</span>
                <select
                  id="tribute-view"
                  value={viewMode}
                  onChange={(e) => setViewMode(e.target.value as ViewMode)}
                  className="hg-select !py-0.5 !px-1.5 text-xs"
                >
                  <option value="u">Usual</option>
                  <option value="s">Scrollable</option>
                  <option value="c">Compressed</option>
                </select>
              </label>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="hg-muted">Show:</span>
                <label className="inline-flex items-center gap-1 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={visible.name}
                    onChange={(e) => setVisible((v) => ({ ...v, name: e.target.checked }))}
                  />
                  <span>name</span>
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={visible.district}
                    onChange={(e) => setVisible((v) => ({ ...v, district: e.target.checked }))}
                  />
                  <span>district</span>
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={visible.personality}
                    onChange={(e) => setVisible((v) => ({ ...v, personality: e.target.checked }))}
                  />
                  <span>personality</span>
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={visible.status}
                    onChange={(e) => setVisible((v) => ({ ...v, status: e.target.checked }))}
                  />
                  <span>status</span>
                </label>
              </div>
            </div>

            <div
              data-testid="tribute-list"
              className={
                viewMode === 's'
                  ? 'max-h-[340px] overflow-y-auto flex flex-wrap gap-1.5'
                  : viewMode === 'c'
                    ? 'flex flex-wrap gap-1'
                    : 'flex flex-wrap gap-1.5'
              }
            >
              {state.tributes.map((t) => {
                const isSelected = selectedSet.has(t.id);
                const statusText = t.alive
                  ? [
                      t.injured ? 'hurt' : 'alive',
                      t.kills > 0 ? `${t.kills} kill${t.kills === 1 ? '' : 's'}` : '',
                    ]
                      .filter(Boolean)
                      .join(', ')
                  : t.cause || 'fallen';

                if (viewMode === 'c') {
                  return (
                    <div
                      key={t.id}
                      title={`${t.name}, D${t.district}, ${t.trait}, ${statusText}`}
                      className="w-[46px] text-center leading-none"
                    >
                      <button
                        type="button"
                        aria-label={`View details for ${t.name}`}
                        onClick={() => onInspectTribute(t.id)}
                        className="p-0 border border-[#bbbbbb] bg-transparent cursor-pointer block mx-auto"
                      >
                        <img
                          src={t.img}
                          alt={t.name}
                          referrerPolicy="no-referrer"
                          className={`w-[42px] h-[42px] object-cover block ${t.alive ? '' : 'hg-dead-img'}`}
                        />
                      </button>
                      <input
                        type="checkbox"
                        aria-label={`Select ${t.name}`}
                        checked={isSelected}
                        disabled={!t.alive}
                        onChange={(e) => onToggleSelect(t.id, e.target.checked)}
                        className="mt-0.5"
                      />
                    </div>
                  );
                }

                const metaParts: string[] = [];
                if (visible.district) metaParts.push(`D${t.district}`);
                if (visible.personality) metaParts.push(t.trait);
                if (visible.status) metaParts.push(statusText);

                return (
                  <div
                    key={t.id}
                    className={`w-[104px] text-center text-xs p-1 border ${
                      isSelected ? 'border-[#222222] bg-[#e9e9e9]' : 'border-[#d4d4d4] bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      aria-label={`View details for ${t.name}`}
                      onClick={() => onInspectTribute(t.id)}
                      className="p-0 border border-[#bbbbbb] bg-transparent cursor-pointer block mx-auto mb-1"
                    >
                      <img
                        src={t.img}
                        alt={t.name}
                        referrerPolicy="no-referrer"
                        className={`w-[74px] h-[74px] object-cover block ${t.alive ? '' : 'hg-dead-img'}`}
                      />
                    </button>
                    <label className="inline-flex items-center gap-1 cursor-pointer max-w-full">
                      <input
                        type="checkbox"
                        aria-label={`Select ${t.name}`}
                        checked={isSelected}
                        disabled={!t.alive}
                        onChange={(e) => onToggleSelect(t.id, e.target.checked)}
                      />
                      {visible.name && (
                        <span className="truncate font-medium">
                          {t.name}
                          {t.isVolunteer ? ' (YOU)' : ''}
                        </span>
                      )}
                    </label>
                    {metaParts.length > 0 && (
                      <div className={`text-[11px] leading-snug mt-0.5 tabular-nums ${t.alive ? 'hg-muted' : 'hg-death'}`}>
                        {metaParts.join(', ')}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="hg-box !my-0 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                className="hg-btn"
                onClick={onFormAlliance}
                disabled={state.over}
              >
                Form alliance
              </button>
              <button
                type="button"
                className="hg-btn"
                onClick={onLeaveAlliances}
                disabled={state.over}
              >
                Leave alliances
              </button>
              {state.selectedIds.length > 0 && (
                <button
                  type="button"
                  className="hg-btn text-xs"
                  onClick={onClearSelection}
                >
                  Clear ({state.selectedIds.length})
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <label htmlFor="kill-method" className="sr-only">
                Kill method
              </label>
              <select
                id="kill-method"
                value={killCode}
                onChange={(e) => setKillCode(e.target.value)}
                className="hg-select max-w-[240px]"
              >
                {killOptions.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="hg-btn hg-btn-danger"
                onClick={() => onKillSelected(killCode)}
                disabled={state.over}
              >
                Kill selected
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <label htmlFor="gm-event-kind" className="sr-only">
                Gamemaker event type
              </label>
              <select
                id="gm-event-kind"
                value={gmKind}
                onChange={(e) => setGmKind(e.target.value as GamemakerKind)}
                className="hg-select"
              >
                <option value="dis">Random disaster</option>
                <option value="mutt">Release mutts</option>
              </select>
              <button
                type="button"
                className="hg-btn"
                onClick={() => onGamemakerEvent(gmKind)}
                disabled={state.over}
              >
                Gamemaker event
              </button>
            </div>

            {state.statusMessage && (
              <div
                role="status"
                className={`text-sm ${
                  state.statusTone === 'error' ? 'hg-death font-semibold' : 'hg-muted'
                }`}
              >
                {state.statusMessage}
              </div>
            )}
          </div>

          <div className="hg-box !my-0">
            <strong className="block mb-1">Alliances</strong>
            <div data-testid="alliances-list" className="text-sm space-y-1">
              {activeAlliances.length === 0 ? (
                <span className="hg-muted">None yet.</span>
              ) : (
                activeAlliances.map((group) => (
                  <div key={group.name}>
                    <strong>{group.name}:</strong>{' '}
                    {group.members.map((m) => m.name).join(', ')}
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
