import { useMemo } from 'react';
import { Button, SelectField, TextAreaField, TextField } from '@/components/ui';
import {
  DEFAULT_TROPHY_BADGE,
  MAX_TROPHIES,
  MAX_TROPHY_CRITERIA_CHARS,
  MAX_TROPHY_THRESHOLD,
  MAX_TROPHY_TITLE_CHARS,
  TROPHY_METRICS,
  isKnownTrophyMetric,
  trophyMetricLabel,
  defaultTrophyCriteria,
  type TrophyDefinition,
  type TrophyMetric,
} from '@poker/protocol';
import { FORM_LABEL_CLASS } from '@/components/ui/TextField';
import { AdminImageField } from '../AdminImageField';
import { TrophyBadgeImg } from '@/features/profile/TrophyBadgeImg';
import { ADMIN_SAVE_BTN, CheckboxRow, EmptyState, PanelBlock, SaveBar, Section } from '../ui';
import { trophyBadgeSrc } from '@/lib/assets';
import { parseTrophiesJson, type TrophiesImportMode } from '../trophyJson';

const IMPORT_MODE_OPTIONS: { value: TrophiesImportMode; label: string }[] = [
  { value: 'merge', label: 'Merge (add / update by id)' },
  { value: 'replace', label: 'Replace all trophies' },
];

export function blankTrophy(index: number): TrophyDefinition {
  const metric: TrophyMetric = 'hands_played';
  const threshold = 10;
  return {
    id: `trophy_${index + 1}`,
    title: 'New trophy',
    criteria: defaultTrophyCriteria(metric, threshold),
    metric,
    threshold,
    badgeImage: DEFAULT_TROPHY_BADGE,
    badgeAlt: 'New trophy',
    enabled: true,
    sort: index,
  };
}

export function TrophiesSection({
  trophies,
  busy,
  busyKey,
  imageUploadDisabled,
  uploadingIndex,
  showJsonImport,
  importJsonText,
  importMode,
  onChange,
  onAdd,
  onRemove,
  onMove,
  onUpload,
  onToggleJsonImport,
  onImportJsonText,
  onImportMode,
  onImportJson,
  onExportJson,
  onSave,
}: {
  trophies: TrophyDefinition[];
  busy: boolean;
  busyKey: string | null;
  imageUploadDisabled: boolean;
  uploadingIndex: number | null;
  showJsonImport: boolean;
  importJsonText: string;
  importMode: TrophiesImportMode;
  onChange: (index: number, patch: Partial<TrophyDefinition>) => void;
  onAdd: () => void;
  onRemove: (index: number) => void;
  onMove: (index: number, dir: -1 | 1) => void;
  onUpload: (index: number) => void;
  onToggleJsonImport: () => void;
  onImportJsonText: (text: string) => void;
  onImportMode: (mode: TrophiesImportMode) => void;
  onImportJson: () => void;
  onExportJson: () => void;
  onSave: (e: React.FormEvent) => void;
}) {
  const importPreview = useMemo(
    () => (showJsonImport ? parseTrophiesJson(importJsonText) : null),
    [showJsonImport, importJsonText],
  );

  return (
    <Section
      title="Trophies"
      description="Badge and criteria for the profile trophy shelf. Players earn a trophy when their stat reaches the threshold."
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            disabled={busy}
            onClick={onExportJson}
            className="min-h-9 px-4 text-xs"
          >
            Export JSON
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={onToggleJsonImport}
            className="min-h-9 px-4 text-xs"
          >
            {showJsonImport ? 'Hide import' : 'Import JSON'}
          </Button>
          <Button
            variant="ghost"
            disabled={busy || trophies.length >= MAX_TROPHIES}
            onClick={onAdd}
            className="min-h-9 px-4 text-xs"
          >
            Add trophy
          </Button>
        </div>
      }
    >
      <form onSubmit={onSave} className="space-y-3">
        {showJsonImport ? (
          <PanelBlock>
            <div>
              <span className={FORM_LABEL_CLASS}>Paste trophy JSON</span>
              <p className="mt-0.5 text-xs text-muted">
                Accepts an array,{' '}
                <code className="font-mono text-[11px]">{'{ "trophies": [...] }'}</code>, or one
                trophy object. Merge updates matching ids and appends new ones; Replace swaps the
                whole list. Save afterward to persist.
              </p>
            </div>
            <TextAreaField
              value={importJsonText}
              onChange={(e) => onImportJsonText(e.target.value)}
              rows={12}
              className={`font-mono text-xs leading-relaxed ${
                importPreview && !importPreview.ok && importJsonText.trim()
                  ? 'border-danger/40 focus:border-danger/50 focus:ring-danger/15'
                  : ''
              }`}
              placeholder={`{\n  "trophies": [{\n    "id": "hundred_hands",\n    "title": "Hundred hands",\n    "criteria": "Play 100 hands",\n    "metric": "hands_played",\n    "threshold": 100,\n    "badgeImage": "/art/art-trophy.webp",\n    "badgeAlt": "Hundred hands trophy",\n    "enabled": true\n  }]\n}`}
              aria-label="Trophies JSON"
              aria-invalid={Boolean(importPreview && !importPreview.ok && importJsonText.trim())}
            />
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-[10rem] max-w-xs flex-1">
                <SelectField
                  label="Import mode"
                  value={importMode}
                  onChange={onImportMode}
                  disabled={busy}
                  options={IMPORT_MODE_OPTIONS}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                disabled={busy || !importJsonText.trim() || importPreview?.ok !== true}
                onClick={onImportJson}
                className="min-h-9 px-4 text-xs"
              >
                Import into editor
              </Button>
            </div>
            {importPreview?.ok === true ? (
              <p className="text-xs text-muted">
                Ready: {importPreview.trophies.length} troph
                {importPreview.trophies.length === 1 ? 'y' : 'ies'} (
                {importPreview.trophies.map((t) => t.title || t.id).join(', ')})
              </p>
            ) : null}
            {importPreview && !importPreview.ok && importJsonText.trim() ? (
              <ul
                className="space-y-1 rounded-lg border border-danger/25 bg-danger/5 px-3 py-2 text-xs text-danger"
                role="alert"
              >
                {importPreview.errors.slice(0, 12).map((err) => (
                  <li key={err}>{err}</li>
                ))}
                {importPreview.errors.length > 12 ? (
                  <li>+{importPreview.errors.length - 12} more</li>
                ) : null}
              </ul>
            ) : null}
          </PanelBlock>
        ) : null}

        {trophies.length === 0 ? (
          <EmptyState>No trophies yet. Add one to start the shelf.</EmptyState>
        ) : (
          trophies.map((trophy, index) => {
            return (
              <PanelBlock key={trophy.id || `trophy-${index}`} className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <TrophyBadgeImg
                    path={trophy.badgeImage}
                    alt=""
                    className="h-10 w-10 object-contain"
                  />
                  <p className="min-w-0 flex-1 font-display text-sm font-semibold text-primary">
                    {trophy.title || 'Untitled'}
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={index === 0 || busy}
                    onClick={() => onMove(index, -1)}
                    className="rounded-md px-2.5 py-1 text-xs"
                  >
                    Up
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={index === trophies.length - 1 || busy}
                    onClick={() => onMove(index, 1)}
                    className="rounded-md px-2.5 py-1 text-xs"
                  >
                    Down
                  </Button>
                  <Button
                    type="button"
                    variant="dangerQuiet"
                    disabled={busy}
                    onClick={() => onRemove(index)}
                    className="px-2.5 py-1 text-xs"
                  >
                    Remove
                  </Button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <TextField
                    label="Title"
                    value={trophy.title}
                    maxLength={MAX_TROPHY_TITLE_CHARS}
                    disabled={busy}
                    onChange={(e) => onChange(index, { title: e.target.value })}
                  />
                  <TextField
                    label="Criteria"
                    value={trophy.criteria}
                    maxLength={MAX_TROPHY_CRITERIA_CHARS}
                    disabled={busy}
                    onChange={(e) => onChange(index, { criteria: e.target.value })}
                  />
                  <SelectField
                    label="Metric"
                    value={trophy.metric}
                    disabled={busy}
                    options={[
                      ...TROPHY_METRICS.map((metric) => ({
                        value: metric,
                        label: trophyMetricLabel(metric),
                      })),
                      ...(isKnownTrophyMetric(trophy.metric)
                        ? []
                        : [{ value: trophy.metric, label: trophyMetricLabel(trophy.metric) }]),
                    ]}
                    onChange={(metric) => {
                      onChange(index, {
                        metric,
                        criteria: defaultTrophyCriteria(metric, trophy.threshold),
                      });
                    }}
                  />
                  <TextField
                    label="Threshold"
                    type="number"
                    min={1}
                    max={MAX_TROPHY_THRESHOLD}
                    value={String(trophy.threshold)}
                    disabled={busy}
                    onChange={(e) => {
                      const threshold = Math.max(1, Math.floor(Number(e.target.value) || 1));
                      onChange(index, { threshold });
                    }}
                  />
                </div>
                <AdminImageField
                  image={trophy.badgeImage}
                  imageAlt={trophy.badgeAlt}
                  disabled={busy}
                  uploading={uploadingIndex === index}
                  uploadDisabled={imageUploadDisabled}
                  resolveSrc={trophyBadgeSrc}
                  fallbackSrc={DEFAULT_TROPHY_BADGE}
                  onImage={(badgeImage) => onChange(index, { badgeImage })}
                  onImageAlt={(badgeAlt) => onChange(index, { badgeAlt })}
                  onUpload={() => onUpload(index)}
                />
                <CheckboxRow
                  checked={trophy.enabled}
                  onChange={(enabled) => onChange(index, { enabled })}
                  title="Show on player shelves"
                  hint="Disabled trophies stay in this list and keep awards already earned."
                />
              </PanelBlock>
            );
          })
        )}
        <SaveBar hint={`${trophies.length}/${MAX_TROPHIES}`}>
          <Button type="submit" disabled={busy} className={ADMIN_SAVE_BTN}>
            {busyKey === 'trophies' ? 'Saving…' : 'Save trophies'}
          </Button>
        </SaveBar>
      </form>
    </Section>
  );
}
