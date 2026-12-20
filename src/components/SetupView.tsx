import React, { useMemo, useState } from 'react';
import { ARENA_NAMES, makeFallbackAvatar, makeLocationPlaceholder, SPOTS } from '../game/data';
import {
  buildRosterPlan,
  clampInt,
  MAX_DISTRICTS,
  MAX_PER_DISTRICT,
  MIN_DISTRICTS,
  MIN_PER_DISTRICT,
} from '../game/engine';
import { ArenaType, GameConfig, RosterEntry, SavedRosterData, SpotName } from '../game/types';
import { cropImageFile } from '../utils/image';

interface SetupViewProps {
  config: GameConfig;
  roster: RosterEntry[];
  locationImages: Partial<Record<SpotName, string>>;
  savedRosters: Record<string, SavedRosterData>;
  errorMessage: string;
  onConfigChange: (next: Partial<GameConfig>) => void;
  onRosterChange: (next: RosterEntry[]) => void;
  onLocationImageChange: (spot: SpotName, dataUrl: string | null) => void;
  onSaveRoster: (name: string) => { ok: boolean; message: string };
  onLoadRoster: (name: string, append: boolean) => void;
  onDeleteRoster: (name: string) => void;
  onStart: () => void;
}

export function SetupView({
  config,
  roster,
  locationImages,
  savedRosters,
  errorMessage,
  onConfigChange,
  onRosterChange,
  onLocationImageChange,
  onSaveRoster,
  onLoadRoster,
  onDeleteRoster,
  onStart,
}: SetupViewProps) {
  const [uploadError, setUploadError] = useState('');
  const [quickName, setQuickName] = useState('');
  const [rosterNameInput, setRosterNameInput] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  const [locUploadError, setLocUploadError] = useState('');

  const plan = useMemo(
    () =>
      buildRosterPlan(
        roster,
        config.numDistricts,
        config.perDistrict,
        config.fillEmpty,
        config.volunteerIndex,
      ),
    [roster, config.numDistricts, config.perDistrict, config.fillEmpty, config.volunteerIndex],
  );

  const assignmentBySource = useMemo(() => {
    const map = new Map<number, number>();
    for (const item of plan.activeEntries) {
      map.set(item.sourceIndex, item.district);
    }
    return map;
  }, [plan.activeEntries]);

  const excludedBySource = useMemo(() => {
    const map = new Map<number, string>();
    for (const item of plan.excludedEntries) {
      map.set(item.sourceIndex, item.reason);
    }
    return map;
  }, [plan.excludedEntries]);

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const added: RosterEntry[] = [];
    const errors: string[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const result = await cropImageFile(file, 96, 96, 0.72);
      if (result.dataUrl) {
        const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 24).trim() || `Tribute ${roster.length + added.length + 1}`;
        added.push({
          id: `u-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          name: cleanName,
          img: result.dataUrl,
          district: null,
        });
      } else if (result.error) {
        errors.push(result.error);
      }
    }

    e.target.value = '';
    setUploadError(errors.join(' '));
    if (added.length > 0) {
      onRosterChange([...roster, ...added]);
    }
  };

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = quickName.trim();
    if (!clean) return;
    const idx = roster.length;
    onRosterChange([
      ...roster,
      {
        id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: clean.slice(0, 24),
        img: makeFallbackAvatar(clean, idx),
        district: null,
      },
    ]);
    setQuickName('');
  };

  const handleUpdateEntry = (index: number, patch: Partial<RosterEntry>) => {
    const next = roster.map((entry, i) => (i === index ? { ...entry, ...patch } : entry));
    onRosterChange(next);
  };

  const handleRemoveEntry = (index: number) => {
    const next = roster.filter((_, i) => i !== index);
    let nextVol = config.volunteerIndex;
    if (nextVol === index) nextVol = -1;
    else if (nextVol > index) nextVol--;
    onRosterChange(next);
    if (nextVol !== config.volunteerIndex) {
      onConfigChange({ volunteerIndex: nextVol });
    }
  };

  const handleClearRoster = () => {
    onRosterChange([]);
    onConfigChange({ volunteerIndex: -1 });
    setUploadError('');
  };

  const handleLocationUpload = async (spot: SpotName, file: File | undefined) => {
    if (!file) return;
    const res = await cropImageFile(file, 320, 180, 0.72);
    if (res.dataUrl) {
      onLocationImageChange(spot, res.dataUrl);
      setLocUploadError('');
    } else {
      setLocUploadError(res.error || `Could not load image for ${spot}.`);
    }
  };

  const handleSaveClick = () => {
    const result = onSaveRoster(rosterNameInput);
    setSaveMessage(result.message);
    if (result.ok) setRosterNameInput('');
  };

  const savedNames = Object.keys(savedRosters);

  return (
    <main className="mx-auto max-w-[1040px] px-3 py-3">
      <h1 className="text-2xl font-bold mb-2">Hunger Games Simulator</h1>

      <fieldset className="hg-box">
        <legend>Arena settings</legend>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-2">
          <label htmlFor="num-districts" className="inline-flex items-center gap-1.5">
            <span>Districts</span>
            <input
              id="num-districts"
              type="number"
              min={MIN_DISTRICTS}
              max={MAX_DISTRICTS}
              value={config.numDistricts}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === '') return;
                onConfigChange({
                  numDistricts: clampInt(Number(raw), MIN_DISTRICTS, MAX_DISTRICTS, config.numDistricts),
                });
              }}
              className="hg-input w-[64px] tabular-nums"
            />
          </label>

          <label htmlFor="per-district" className="inline-flex items-center gap-1.5">
            <span>Tributes per district</span>
            <input
              id="per-district"
              type="number"
              min={MIN_PER_DISTRICT}
              max={MAX_PER_DISTRICT}
              value={config.perDistrict}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === '') return;
                onConfigChange({
                  perDistrict: clampInt(Number(raw), MIN_PER_DISTRICT, MAX_PER_DISTRICT, config.perDistrict),
                });
              }}
              className="hg-input w-[64px] tabular-nums"
            />
          </label>

          <span className="text-sm hg-muted tabular-nums" data-testid="slot-summary">
            Active: <strong>{plan.activeCount}</strong> tributes ({plan.numDistricts} district
            {plan.numDistricts === 1 ? '' : 's'} × {plan.perDistrict} max per district = {plan.maxSlots} slots)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-2">
          <label htmlFor="arena-type" className="inline-flex items-center gap-1.5">
            <span>Arena type</span>
            <select
              id="arena-type"
              value={config.loc}
              onChange={(e) => onConfigChange({ loc: e.target.value as ArenaType })}
              className="hg-select"
            >
              {ARENA_NAMES.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>

          <label htmlFor="lethality" className="inline-flex items-center gap-1.5">
            <span>Lethality</span>
            <select
              id="lethality"
              value={String(config.lethality)}
              onChange={(e) => onConfigChange({ lethality: Number(e.target.value) })}
              className="hg-select"
            >
              <option value="0.5">Low</option>
              <option value="1">Normal</option>
              <option value="1.8">Brutal</option>
            </select>
          </label>

          <label htmlFor="gm-freq" className="inline-flex items-center gap-1.5">
            <span>Gamemaker events</span>
            <select
              id="gm-freq"
              value={String(config.gamemakerChance)}
              onChange={(e) => onConfigChange({ gamemakerChance: Number(e.target.value) })}
              className="hg-select"
            >
              <option value="0">Never</option>
              <option value="0.15">Rare</option>
              <option value="0.35">Normal</option>
              <option value="0.6">Frequent</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.mutts}
              onChange={(e) => onConfigChange({ mutts: e.target.checked })}
            />
            <span>Mutts</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.bloodbath}
              onChange={(e) => onConfigChange({ bloodbath: e.target.checked })}
            />
            <span>Bloodbath</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.feast}
              onChange={(e) => onConfigChange({ feast: e.target.checked })}
            />
            <span>Feast on Day 3</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.careersAllied}
              onChange={(e) => onConfigChange({ careersAllied: e.target.checked })}
            />
            <span>Careers (districts 1, 2, 4) start allied</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.fillEmpty}
              onChange={(e) => onConfigChange({ fillEmpty: e.target.checked })}
            />
            <span>Fill empty slots with random tributes</span>
          </label>
        </div>
      </fieldset>

      <fieldset className="hg-box">
        <legend>Tributes</legend>
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <label htmlFor="tribute-files" className="inline-flex items-center gap-1.5">
            <span>Upload images (one tribute per image):</span>
            <input
              id="tribute-files"
              type="file"
              accept="image/*"
              multiple
              onChange={handleFiles}
              className="hg-input text-sm"
            />
          </label>
          <button
            type="button"
            className="hg-btn text-sm"
            onClick={() => onConfigChange({ volunteerIndex: -1 })}
          >
            No volunteer
          </button>
          {roster.length > 0 && (
            <button
              type="button"
              className="hg-btn text-sm"
              onClick={handleClearRoster}
            >
              Clear roster
            </button>
          )}
        </div>

        <form onSubmit={handleQuickAdd} className="flex flex-wrap items-center gap-1.5 mb-2">
          <label htmlFor="quick-tribute-name" className="sr-only">
            Add tribute by name
          </label>
          <input
            id="quick-tribute-name"
            type="text"
            placeholder="Add tribute name (optional)"
            value={quickName}
            onChange={(e) => setQuickName(e.target.value)}
            maxLength={24}
            className="hg-input w-[210px]"
          />
          <button type="submit" className="hg-btn">
            Add tribute
          </button>
        </form>

        <div className="text-sm mb-2 tabular-nums">
          {roster.length} uploaded/added, {plan.maxSlots} slots
          {config.fillEmpty && roster.length < plan.maxSlots
            ? ` (${plan.maxSlots - roster.length} will be filled randomly)`
            : ''}
          {plan.excludedEntries.length > 0 && (
            <span className="hg-death">
              {' '}
              — {plan.excludedEntries.length} extra tribute
              {plan.excludedEntries.length > 1 ? 's' : ''} will be left out
            </span>
          )}
          {!plan.volunteerInBounds && config.volunteerIndex >= 0 && (
            <span className="hg-death">
              {' '}
              — Selected volunteer is outside the active slot limit.
            </span>
          )}
        </div>

        {uploadError && (
          <div className="text-sm hg-death mb-2" role="alert">
            {uploadError}
          </div>
        )}

        {roster.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-2" data-testid="setup-roster">
            {roster.map((entry, idx) => {
              const assignedDistrict = assignmentBySource.get(idx);
              const excludedReason = excludedBySource.get(idx);
              const isVol = config.volunteerIndex === idx;
              return (
                <div
                  key={entry.id}
                  className={`w-[126px] text-center text-xs p-1.5 border ${
                    excludedReason ? 'border-[#b00020] bg-[#fcecef]' : 'border-[#bbbbbb] bg-white'
                  }`}
                >
                  <img
                    src={entry.img}
                    alt={entry.name}
                    referrerPolicy="no-referrer"
                    className={`w-[80px] h-[80px] object-cover mx-auto mb-1 border border-[#bbbbbb] ${
                      excludedReason ? 'hg-dead-img' : ''
                    }`}
                  />
                  <input
                    type="text"
                    aria-label={`Name for tribute ${idx + 1}`}
                    value={entry.name}
                    maxLength={24}
                    onChange={(e) => handleUpdateEntry(idx, { name: e.target.value })}
                    className="hg-input w-full text-xs !m-0 !mb-1 !px-1 !py-0.5"
                  />
                  <div className="mb-1">
                    <label className="sr-only" htmlFor={`dist-${entry.id}`}>
                      District for {entry.name}
                    </label>
                    <select
                      id={`dist-${entry.id}`}
                      value={entry.district ?? ''}
                      onChange={(e) =>
                        handleUpdateEntry(idx, {
                          district: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                      className="hg-select w-full text-xs !m-0 !px-1 !py-0.5"
                    >
                      <option value="">
                        Auto{assignedDistrict ? ` (D${assignedDistrict})` : ''}
                      </option>
                      {Array.from({ length: plan.numDistricts }, (_, dIdx) => dIdx + 1).map((d) => (
                        <option key={d} value={d}>
                          District {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className={`mb-1 tabular-nums ${excludedReason ? 'hg-death font-semibold' : ''}`}>
                    {excludedReason ? 'Left out (full)' : `District ${assignedDistrict ?? 1}`}
                  </div>
                  <label className="inline-flex items-center gap-1 cursor-pointer mb-1">
                    <input
                      type="radio"
                      name="volunteer"
                      checked={isVol}
                      onChange={() => onConfigChange({ volunteerIndex: idx })}
                    />
                    <span>Volunteer</span>
                  </label>
                  <div>
                    <button
                      type="button"
                      className="hg-btn text-xs !py-0.5 !px-1.5"
                      aria-label={`Remove ${entry.name}`}
                      onClick={() => handleRemoveEntry(idx)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </fieldset>

      <fieldset className="hg-box">
        <legend>Location images (optional)</legend>
        {locUploadError && (
          <div className="text-sm hg-death mb-2" role="alert">
            {locUploadError}
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-1.5">
          {SPOTS.map((spot) => {
            const customImg = locationImages[spot];
            return (
              <div key={spot} className="bg-white border border-[#bbbbbb] p-1 text-center text-xs">
                <img
                  src={customImg || makeLocationPlaceholder(spot)}
                  alt={`${spot} arena location`}
                  referrerPolicy="no-referrer"
                  className="w-full aspect-[2/1] object-cover border border-[#bbbbbb] mb-1"
                />
                <div className="font-bold leading-tight mb-0.5">{spot}</div>
                <label className="hg-btn text-[11px] inline-block !py-0.5 !px-1.5 cursor-pointer">
                  <span>{customImg ? 'Change' : 'Upload'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    aria-label={`Upload image for ${spot}`}
                    onChange={(e) => {
                      handleLocationUpload(spot, e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
                {customImg && (
                  <button
                    type="button"
                    className="hg-btn text-[11px] !py-0.5 !px-1.5"
                    aria-label={`Reset image for ${spot}`}
                    onClick={() => onLocationImageChange(spot, null)}
                  >
                    Reset
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="hg-box">
        <legend>Save and load tributes (stays in this browser)</legend>
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <label htmlFor="roster-name" className="sr-only">
            Roster name
          </label>
          <input
            id="roster-name"
            type="text"
            placeholder="Roster name"
            value={rosterNameInput}
            onChange={(e) => setRosterNameInput(e.target.value)}
            maxLength={40}
            className="hg-input w-[200px]"
          />
          <button type="button" className="hg-btn" onClick={handleSaveClick}>
            Save current tributes
          </button>
          {saveMessage && <span className="text-sm hg-muted">{saveMessage}</span>}
        </div>
        {savedNames.length === 0 ? (
          <div className="text-sm hg-muted">No saved rosters yet.</div>
        ) : (
          <div className="space-y-1 text-sm">
            {savedNames.map((name) => {
              const saved = savedRosters[name];
              const count = saved?.entries?.length ?? 0;
              return (
                <div key={name} className="flex flex-wrap items-center gap-1.5">
                  <span>
                    <strong>{name}</strong> ({count}
                    {saved?.numDistricts && saved?.perDistrict
                      ? `, ${saved.numDistricts}×${saved.perDistrict}`
                      : ''}
                    )
                  </span>
                  <button
                    type="button"
                    className="hg-btn text-xs"
                    aria-label={`Load roster ${name}`}
                    onClick={() => onLoadRoster(name, false)}
                  >
                    Load
                  </button>
                  <button
                    type="button"
                    className="hg-btn text-xs"
                    aria-label={`Add roster ${name} to current`}
                    onClick={() => onLoadRoster(name, true)}
                  >
                    Add to current
                  </button>
                  <button
                    type="button"
                    className="hg-btn text-xs hg-btn-danger"
                    aria-label={`Delete roster ${name}`}
                    onClick={() => onDeleteRoster(name)}
                  >
                    Delete
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </fieldset>

      <div className="flex flex-wrap items-center gap-3 mt-3 mb-6">
        <button
          type="button"
          data-start="true"
          onClick={onStart}
          className="hg-btn hg-btn-primary"
        >
          Start the Games
        </button>
        {errorMessage && (
          <span className="hg-death text-sm font-semibold" role="alert">
            {errorMessage}
          </span>
        )}
      </div>
    </main>
  );
}
