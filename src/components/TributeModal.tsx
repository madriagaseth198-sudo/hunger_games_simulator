import React, { useEffect } from 'react';
import { makeLocationPlaceholder } from '../game/data';
import { getActiveAlliances } from '../game/engine';
import { GameState, SpotName } from '../game/types';

interface TributeModalProps {
  state: GameState;
  tributeId: number;
  locationImages: Partial<Record<SpotName, string>>;
  onClose: () => void;
  onSelectTribute: (tributeId: number) => void;
}

export function TributeModal({
  state,
  tributeId,
  locationImages,
  onClose,
  onSelectTribute,
}: TributeModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const tribute = state.tributes[tributeId];
  if (!tribute) return null;

  const killer = tribute.killedById != null ? state.tributes[tribute.killedById] ?? null : null;
  const victims = state.tributes.filter((t) => t.killedById === tribute.id);
  const alliances = getActiveAlliances(state)
    .filter((g) => g.members.some((m) => m.id === tribute.id))
    .map((g) => g.name);
  const deathEvent =
    tribute.deathEventId != null ? state.events[tribute.deathEventId] ?? null : null;
  const historyEvents = tribute.historyIds
    .map((id) => state.events[id])
    .filter((ev): ev is NonNullable<typeof ev> => Boolean(ev));

  const spotImage = tribute.deathSpot
    ? locationImages[tribute.deathSpot] || makeLocationPlaceholder(tribute.deathSpot)
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Details for ${tribute.name}`}
      className="fixed inset-0 bg-black/70 flex items-center justify-center p-3 z-50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white text-[#222222] border border-[#bbbbbb] p-4 max-w-[490px] w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-start gap-3 mb-3">
          <img
            src={tribute.img}
            alt={tribute.name}
            referrerPolicy="no-referrer"
            className={`w-[96px] h-[96px] object-cover border border-[#bbbbbb] shrink-0 ${
              tribute.alive ? '' : 'hg-dead-img'
            }`}
          />
          <div className="flex-1 min-w-0">
            <h2 className="text-xl font-bold leading-tight m-0">{tribute.name}</h2>
            <div className="text-sm mt-0.5 tabular-nums">
              District {tribute.district}, {tribute.trait}
              {tribute.isVolunteer ? ', you volunteered' : ''}
            </div>
            <div className={`text-sm font-bold mt-1 ${tribute.alive ? '' : 'hg-death'}`}>
              {tribute.alive
                ? state.over
                  ? 'Victor'
                  : `Alive${tribute.injured ? ' (wounded)' : ''}`
                : 'Fallen'}
            </div>
          </div>
          <button
            type="button"
            className="hg-btn shrink-0"
            onClick={onClose}
            aria-label="Close details"
          >
            Close
          </button>
        </div>

        {!tribute.alive && (
          <div className="mb-3">
            <table className="w-full text-sm border-collapse mb-2">
              <tbody>
                <tr>
                  <td className="py-1 pr-3 hg-muted align-top whitespace-nowrap">Killed by</td>
                  <td className="py-1 align-top">
                    {killer ? (
                      <button
                        type="button"
                        onClick={() => onSelectTribute(killer.id)}
                        className="inline-flex items-center gap-1.5 bg-transparent border-0 p-0 cursor-pointer underline"
                      >
                        <img
                          src={killer.img}
                          alt={killer.name}
                          referrerPolicy="no-referrer"
                          className="w-[28px] h-[28px] object-cover border border-[#bbbbbb]"
                        />
                        <span>{killer.name}</span>
                      </button>
                    ) : (
                      <span>{tribute.sourceLabel || 'The arena'}</span>
                    )}
                  </td>
                </tr>
                <tr>
                  <td className="py-1 pr-3 hg-muted align-top whitespace-nowrap">Cause of death</td>
                  <td className="py-1 align-top">{tribute.cause || 'Unknown'}</td>
                </tr>
                <tr>
                  <td className="py-1 pr-3 hg-muted align-top whitespace-nowrap">When</td>
                  <td className="py-1 align-top">{tribute.deathPhase || 'Unknown'}</td>
                </tr>
                <tr>
                  <td className="py-1 pr-3 hg-muted align-top whitespace-nowrap">Where</td>
                  <td className="py-1 align-top">{tribute.deathSpot || 'Unknown'}</td>
                </tr>
              </tbody>
            </table>

            {spotImage && (
              <img
                src={spotImage}
                alt={tribute.deathSpot || 'Arena location'}
                referrerPolicy="no-referrer"
                className="w-full aspect-[16/9] object-cover border border-[#bbbbbb] mb-1.5"
              />
            )}

            {deathEvent && (
              <div className="text-sm hg-death font-medium">{deathEvent.text}</div>
            )}
          </div>
        )}

        <div className="text-sm space-y-1 mb-3">
          <div>
            <strong>Kills:</strong>{' '}
            {victims.length > 0 ? victims.map((v) => v.name).join(', ') : tribute.kills > 0 ? tribute.kills : 'none'}
          </div>
          <div>
            <strong>Alliances:</strong> {alliances.length > 0 ? alliances.join(', ') : 'none'}
          </div>
        </div>

        <div>
          <strong className="text-sm block mb-1 tabular-nums">
            Involved events ({historyEvents.length})
          </strong>
          <div className="max-h-[200px] overflow-y-auto border border-[#bbbbbb] bg-[#f9f9f9] px-2">
            {historyEvents.length === 0 ? (
              <div className="py-2 text-sm hg-muted">No recorded events yet.</div>
            ) : (
              historyEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="py-1.5 text-sm border-b border-[#d4d4d4] last:border-b-0"
                >
                  <span className={`hg-badge ${ev.kind === 'death' ? 'hg-badge-death' : ''}`}>
                    {ev.phase}
                  </span>
                  <span>{ev.text}</span>
                  {ev.spot && <small className="hg-muted ml-1">[{ev.spot}]</small>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
