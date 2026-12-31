'use client';

import { useMemo } from 'react';
import { BOT_PERSONALITY_IDS, type BotPersonalityId } from '@poker/engine';
import { Button } from '@/components/ui/Button';
import { SelectField, TextAreaField, TextField, FORM_LABEL_CLASS } from '@/components/ui/TextField';
import type { BotPersona, BotPersonaAnalytics } from '@/lib/api';
import { PERSONALITY_LABELS } from '../botRoster';
import {
  formatSignedChips,
  MAX_BOT_PERSONAS,
  parseBotPersonasJson,
  type BotPersonasImportMode,
} from '../botPersonas';
import {
  ADMIN_SAVE_BTN,
  AdminTableShell,
  DataTable,
  EmptyState,
  PanelBlock,
  SaveBar,
  Section,
  Td,
  Th,
  THead,
  Tr,
} from '../ui';

const IMPORT_MODE_OPTIONS: { value: BotPersonasImportMode; label: string }[] = [
  { value: 'merge', label: 'Merge (add / update by id)' },
  { value: 'replace', label: 'Replace all named bots' },
];

const PERSONALITY_OPTIONS = BOT_PERSONALITY_IDS.map((id) => ({
  value: id as string,
  label: PERSONALITY_LABELS[id],
}));

export function BotPersonasSection({
  personas,
  analytics,
  showJsonImport,
  importJsonText,
  importMode,
  busy,
  onChange,
  onAdd,
  onRemove,
  onResetDefaults,
  onToggleJsonImport,
  onImportJsonText,
  onImportMode,
  onImportJson,
  onExportJson,
  onRefreshAnalytics,
  onSave,
}: {
  personas: BotPersona[];
  analytics: BotPersonaAnalytics | null;
  showJsonImport: boolean;
  importJsonText: string;
  importMode: BotPersonasImportMode;
  busy: boolean;
  onChange: (id: string, patch: Partial<BotPersona>) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onResetDefaults: () => void;
  onToggleJsonImport: () => void;
  onImportJsonText: (text: string) => void;
  onImportMode: (mode: BotPersonasImportMode) => void;
  onImportJson: () => void;
  onExportJson: () => void;
  onRefreshAnalytics: () => void;
  onSave: (e: React.FormEvent) => void;
}) {
  const importPreview = useMemo(
    () => (showJsonImport ? parseBotPersonasJson(importJsonText) : null),
    [showJsonImport, importJsonText],
  );

  return (
    <div className="space-y-6">
      <Section
        title="Named table bots"
        description="Human-like names that only sit and play at public or private tables. They are not user accounts. Each bot keeps a signed chip total for personality analytics."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs tabular-nums text-muted">
              {personas.length}/{MAX_BOT_PERSONAS}
            </span>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={onExportJson}
              size="sm"
            >
              Export JSON
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={onResetDefaults}
              size="sm"
            >
              Reset to defaults
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={onToggleJsonImport}
              size="sm"
            >
              {showJsonImport ? 'Hide import' : 'Import JSON'}
            </Button>
            <Button
              variant="ghost"
              disabled={busy || personas.length >= MAX_BOT_PERSONAS}
              onClick={onAdd}
              size="sm"
            >
              Add bot
            </Button>
          </div>
        }
      >
        <form onSubmit={onSave} className="space-y-4">
          {showJsonImport ? (
            <PanelBlock>
              <div>
                <span className={FORM_LABEL_CLASS}>Paste named bot JSON</span>
                <p className="mt-0.5 text-xs text-muted">
                  Accepts an array,{' '}
                  <code className="font-mono text-[11px]">{'{ "personas": [...] }'}</code>, or one
                  bot object. Each bot needs a <code className="font-mono text-[11px]">name</code> and
                  optional <code className="font-mono text-[11px]">id</code>,{' '}
                  <code className="font-mono text-[11px]">personality</code>, and{' '}
                  <code className="font-mono text-[11px]">enabled</code>. Merge updates matching ids
                  and appends new ones; Replace swaps the whole list. Save afterward to persist.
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
                placeholder={`{\n  "personas": [{\n    "id": "ayush",\n    "name": "Ayush",\n    "personality": "balanced",\n    "enabled": true\n  }]\n}`}
                aria-label="Named bots JSON"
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
                  size="sm"
                >
                  Import into editor
                </Button>
              </div>
              {importPreview?.ok === true ? (
                <p className="text-xs text-muted">
                  Ready: {importPreview.personas.length} bot
                  {importPreview.personas.length === 1 ? '' : 's'} (
                  {importPreview.personas.map((p) => p.name || p.id).join(', ')})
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

          {personas.length === 0 ? (
            <EmptyState>No named bots yet. Tables will fall back to bot-group names.</EmptyState>
          ) : (
            <AdminTableShell>
              <DataTable minWidth="640px">
                <THead>
                  <Th>Name</Th>
                  <Th>Personality</Th>
                  <Th>Enabled</Th>
                  <Th> </Th>
                </THead>
                <tbody>
                  {personas.map((persona) => (
                    <Tr key={persona.id}>
                      <Td>
                        <TextField
                          value={persona.name}
                          onChange={(e) => onChange(persona.id, { name: e.target.value.slice(0, 24) })}
                          maxLength={24}
                          aria-label={`Name for ${persona.id}`}
                        />
                      </Td>
                      <Td>
                        <SelectField
                          value={persona.personality}
                          onChange={(value) =>
                            onChange(persona.id, { personality: value as BotPersonalityId })
                          }
                          options={PERSONALITY_OPTIONS}
                          aria-label={`Personality for ${persona.name || persona.id}`}
                        />
                      </Td>
                      <Td>
                        <label className="inline-flex items-center gap-2 text-sm text-primary">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-sidebar"
                            checked={persona.enabled}
                            onChange={(e) => onChange(persona.id, { enabled: e.target.checked })}
                          />
                          Seated
                        </label>
                      </Td>
                      <Td>
                        <Button
                          type="button"
                          variant="dangerQuiet"
                          disabled={busy}
                          onClick={() => onRemove(persona.id)}
                          size="sm"
                        >
                          Remove
                        </Button>
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </DataTable>
            </AdminTableShell>
          )}
          <SaveBar>
            <Button type="submit" disabled={busy} className={ADMIN_SAVE_BTN}>
              Save named bots
            </Button>
          </SaveBar>
        </form>
      </Section>

      <Section
        title="Personality chip analytics"
        description="Signed chip results for named table bots after each hand. Negative means the named bots lost chips. Vs humans counts only chips moved against player seats."
        action={
          <Button
            variant="ghost"
            disabled={busy}
            onClick={onRefreshAnalytics}
            size="sm"
          >
            Refresh
          </Button>
        }
      >
        {!analytics ? (
          <EmptyState>Analytics have not loaded yet.</EmptyState>
        ) : (
          <div className="space-y-5">
            <AdminTableShell>
              <DataTable minWidth="720px">
                <THead>
                  <Th>Personality</Th>
                  <Th>Hands</Th>
                  <Th>Wins</Th>
                  <Th>Net chips</Th>
                  <Th>Vs humans</Th>
                  <Th>Public</Th>
                  <Th>Private</Th>
                </THead>
                <tbody>
                  {analytics.personalities.map((row) => (
                    <Tr key={row.personality}>
                      <Td>{PERSONALITY_LABELS[row.personality]}</Td>
                      <Td>{row.hands.toLocaleString()}</Td>
                      <Td>{row.wins.toLocaleString()}</Td>
                      <Td>{formatSignedChips(row.net)}</Td>
                      <Td>{formatSignedChips(row.vsHumans)}</Td>
                      <Td>{row.publicHands.toLocaleString()}</Td>
                      <Td>{row.privateHands.toLocaleString()}</Td>
                    </Tr>
                  ))}
                </tbody>
              </DataTable>
            </AdminTableShell>
            <AdminTableShell>
              <DataTable minWidth="720px">
                <THead>
                  <Th>Bot</Th>
                  <Th>Personality</Th>
                  <Th>Hands</Th>
                  <Th>Net chips</Th>
                  <Th>Vs humans</Th>
                </THead>
                <tbody>
                  {analytics.personas.map((row) => (
                    <Tr key={row.id}>
                      <Td>{row.name}</Td>
                      <Td>{PERSONALITY_LABELS[row.personality]}</Td>
                      <Td>{row.hands.toLocaleString()}</Td>
                      <Td>{formatSignedChips(row.net)}</Td>
                      <Td>{formatSignedChips(row.vsHumans)}</Td>
                    </Tr>
                  ))}
                </tbody>
              </DataTable>
            </AdminTableShell>
          </div>
        )}
      </Section>
    </div>
  );
}
