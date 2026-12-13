import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Send,
  Trash2,
  Bot,
  User,
  Sparkles,
  AlertTriangle,
  Sliders,
} from 'lucide-react';
import {
  ChatMessage,
  DesktopFile,
  DriveInfo,
  GeminiModelId,
  LedgerEntry,
  SortingRules,
} from '../types';
import { formatBytes } from '../utils/hashAndFormat';

interface GeminiChatViewProps {
  files: DesktopFile[];
  drives: DriveInfo[];
  rules: SortingRules;
  ledger: LedgerEntry[];
  duplicateGroupsCount: number;
  reclaimableBytes: number;
  jobsCompletedCount: number;
}

interface RolePreset {
  id: string;
  label: string;
  recommendedModel: GeminiModelId;
  summary: string;
  systemInstruction: string;
}

const ROLE_PRESETS: RolePreset[] = [
  {
    id: 'general',
    label: 'Desktop Organizer Assistant',
    recommendedModel: 'gemini-4-hydrogen',
    summary: 'General cleanup advice, sorting questions, and LitDesktop guidance',
    systemInstruction:
      'You are LitDesktop Assistant, a practical Windows 11 desktop file organization helper. Give clear, concise recommendations tailored to the user’s desktop clutter, date rules, and duplicate files.',
  },
  {
    id: 'fast',
    label: 'Fast Triage Helper',
    recommendedModel: 'gemini-3.1-flash-lite',
    summary: 'Ultra-fast responses for quick Move vs Leave file checks',
    systemInstruction:
      'You are LitDesktop Fast Triage. Answer in crisp bullet points (under 5 lines unless asked for more) helping the user decide quickly which desktop files to move, leave, or recycle.',
  },
  {
    id: 'interactive',
    label: 'Rule & PowerShell Architect',
    recommendedModel: 'gemini-4-argon',
    summary: 'Complex interactive date-folder designs & Windows 11 PowerShell customization',
    systemInstruction:
      'You are LitDesktop Workflow Architect. Help the user craft custom Windows 11 PowerShell sorting rules, Task Scheduler sweeps, collision-safe folder trees, and interactive cleanup workflows.',
  },
  {
    id: 'deep',
    label: 'Deep Auditor & Space Strategist',
    recommendedModel: 'gemini-4-carbon',
    summary: 'Deep reasoning for Space Guard thresholds, SHA-256 integrity, and batch edge cases',
    systemInstruction:
      'You are LitDesktop Deep Auditor. Reason step-by-step about non-C: drive capacity margins, cryptographic SHA-256 duplicate resolution, safe undo guarantees, and edge-case failure modes.',
  },
];

const MODEL_OPTIONS: Array<{ id: GeminiModelId; label: string; badge: string }> = [
  { id: 'gemini-4-hydrogen', label: 'gemini-4-hydrogen', badge: 'General Tasks' },
  { id: 'gemini-3.1-flash-lite', label: 'gemini-3.1-flash-lite', badge: 'Fast Responses' },
  { id: 'gemini-4-argon', label: 'gemini-4-argon', badge: 'Complex Interactive' },
  { id: 'gemini-4-carbon', label: 'gemini-4-carbon', badge: 'Deep Reasoning' },
];

const QUICK_PROMPTS = [
  'Which clutter files on my Desktop look safest to move first?',
  'Explain how much space my SHA-256 duplicates are wasting and what to wipe vs recycle.',
  'Suggest a cleaner date hierarchy rule for my current Desktop files.',
  'Audit my destination drive free-space margins right now.',
];

export const GeminiChatView: React.FC<GeminiChatViewProps> = ({
  files,
  drives,
  rules,
  ledger,
  duplicateGroupsCount,
  reclaimableBytes,
  jobsCompletedCount,
}) => {
  const [selectedRoleId, setSelectedRoleId] = useState<string>('general');
  const [selectedModel, setSelectedModel] = useState<GeminiModelId>('gemini-4-hydrogen');
  const [systemInstruction, setSystemInstruction] = useState<string>(
    ROLE_PRESETS[0].systemInstruction
  );
  const [showSystemEditor, setShowSystemEditor] = useState<boolean>(false);
  const [input, setInput] = useState<string>('');
  const [isSending, setIsSending] = useState<boolean>(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-msg',
      role: 'model',
      model: 'gemini-4-hydrogen',
      timestamp: new Date().toISOString(),
      text: 'Hi! I am your LitDesktop multi-turn assistant. Pick a role above or ask me anything about your Desktop clutter, SHA-256 duplicate groups, destination drive space margins, or Windows 11 PowerShell rules.',
    },
  ]);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, isSending]);

  const handleSelectRole = (role: RolePreset) => {
    setSelectedRoleId(role.id);
    setSelectedModel(role.recommendedModel);
    setSystemInstruction(role.systemInstruction);
  };

  const buildWorkspaceContext = () => {
    const clutter = files.filter((f) => f.status === 'clutter');
    const clutterBytes = clutter.reduce((s, f) => s + f.sizeBytes, 0);
    const driveSummary = drives
      .map(
        (d) =>
          `${d.letter} (${d.label}, ${formatBytes(Math.max(0, d.totalBytes - d.usedBytes))} free${
            d.exemptFromSpaceCheck ? ', C: exempt' : ''
          })`
      )
      .join('; ');
    const sampleNames = clutter
      .slice(0, 12)
      .map((f) => `${f.name} (${f.category}, ${formatBytes(f.sizeBytes)})`)
      .join(', ');

    return [
      systemInstruction.trim(),
      '',
      'Live LitDesktop Workspace Snapshot:',
      `- Pending desktop clutter: ${clutter.length} files (${formatBytes(clutterBytes)})`,
      `- Duplicate SHA-256 groups: ${duplicateGroupsCount} (${formatBytes(reclaimableBytes)} reclaimable)`,
      `- Active destination rule: ${rules.destinationDrive}\\${rules.baseFolder} | Pattern: ${rules.datePattern} (${rules.dateBasis}) | Min age: ${rules.minAgeDays}d | Safety buffer: ${rules.safetyMarginPercent}% (C: exempt)`,
      `- Drives: ${driveSummary}`,
      `- Recorded ledger entries: ${ledger.length} | Completed cleanups this session/device: ${jobsCompletedCount}`,
      sampleNames ? `- Sample pending files: ${sampleNames}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  };

  const sendMessage = async (textOverride?: string) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || isSending) return;

    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    const historyForApi = messages
      .filter((m) => !m.error && m.id !== 'welcome-msg')
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    if (!textOverride) setInput('');
    setIsSending(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: selectedModel,
          systemInstruction: buildWorkspaceContext(),
          history: historyForApi,
          message: trimmed,
        }),
      });

      const data = (await response.json()) as {
        reply?: string;
        error?: string;
        details?: string;
      };

      if (!response.ok) {
        const errText = [data.error || 'Request failed.', data.details]
          .filter(Boolean)
          .join(' ');
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'model',
            model: selectedModel,
            timestamp: new Date().toISOString(),
            text: errText,
            error: true,
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          role: 'model',
          model: selectedModel,
          timestamp: new Date().toISOString(),
          text: data.reply || 'Done.',
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'model',
          model: selectedModel,
          timestamp: new Date().toISOString(),
          text:
            err instanceof Error
              ? `Network error contacting assistant endpoint: ${err.message}`
              : 'Network error contacting assistant endpoint.',
          error: true,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Role & Model Control Header */}
      <section className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              LitDesktop AI Multi-Turn Assistant
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Choose a role and Gemini model routing tier. System instructions stay grounded in your active Desktop scan and Space Guard rules.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value as GeminiModelId)}
              aria-label="Select Gemini model"
              className="px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0067C0]"
            >
              {MODEL_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} · {m.badge}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowSystemEditor((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>{showSystemEditor ? 'Hide System Role' : 'Edit System Role'}</span>
            </button>

            <button
              type="button"
              onClick={() => setMessages((prev) => prev.slice(0, 1))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Thread</span>
            </button>
          </div>
        </div>

        {/* Role Selector Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {ROLE_PRESETS.map((role) => {
            const isSelected = role.id === selectedRoleId;
            return (
              <motion.button
                key={role.id}
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => handleSelectRole(role)}
                className={`p-3 rounded-lg border text-left transition-colors ${
                  isSelected
                    ? 'border-[#0067C0] bg-[#0067C0]/8 dark:bg-[#0067C0]/15'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {role.label}
                </div>
                <div className="text-[11px] font-mono text-[#0067C0] dark:text-[#60A5FA] mt-0.5">
                  {role.recommendedModel}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                  {role.summary}
                </div>
              </motion.button>
            );
          })}
        </div>

        {showSystemEditor && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
            <label
              htmlFor="system-instruction-input"
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
            >
              Active System Instruction (Role Persona)
            </label>
            <textarea
              id="system-instruction-input"
              rows={2}
              value={systemInstruction}
              onChange={(e) => setSystemInstruction(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0067C0]"
            />
          </div>
        )}
      </section>

      {/* Scrollable Multi-Turn Thread */}
      <section className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col h-[520px]">
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto p-5 space-y-4"
        >
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className={`flex items-start gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                      msg.error
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        : 'bg-[#0067C0]/12 text-[#0067C0] dark:text-[#60A5FA]'
                    }`}
                  >
                    {msg.error ? (
                      <AlertTriangle className="w-4 h-4" />
                    ) : (
                      <Bot className="w-4 h-4" />
                    )}
                  </div>
                )}

                <div
                  className={`max-w-[78%] rounded-xl px-4 py-3 text-xs leading-relaxed border ${
                    isUser
                      ? 'bg-[#0067C0] text-white border-[#0067C0]'
                      : msg.error
                        ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200'
                        : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4 text-[10.5px] opacity-75 mb-1 font-mono">
                    <span>
                      {isUser ? 'You' : msg.model || selectedModel}
                    </span>
                    <span className="tabular-nums">
                      {new Date(msg.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="whitespace-pre-wrap break-words">{msg.text}</div>
                </div>

                {isUser && (
                  <div className="w-7 h-7 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-4 h-4" />
                  </div>
                )}
              </motion.div>
            );
          })}

          {isSending && (
            <div className="flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
              <Sparkles className="w-4 h-4 text-[#0067C0] dark:text-[#60A5FA] animate-spin" />
              <span className="font-mono">Generating response via {selectedModel}...</span>
            </div>
          )}
        </div>

        {/* Suggested Prompts Strip */}
        <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 flex items-center gap-2 overflow-x-auto">
          {QUICK_PROMPTS.map((qp) => (
            <button
              key={qp}
              type="button"
              disabled={isSending}
              onClick={() => sendMessage(qp)}
              className="px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#0067C0] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {qp}
            </button>
          ))}
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-3 bg-white dark:bg-[#161F30]"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Message ${selectedModel}...`}
            aria-label="Message LitDesktop AI Assistant"
            disabled={isSending}
            className="flex-1 px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0067C0]"
          />
          <motion.button
            type="submit"
            whileTap={{ scale: 0.96 }}
            disabled={isSending || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0067C0] hover:bg-[#0056A3] disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send</span>
          </motion.button>
        </form>
      </section>
    </div>
  );
};
