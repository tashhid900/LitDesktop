import React, { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  XCircle,
  Play,
  Database,
  Clock,
  ShieldCheck,
  Cpu,
} from 'lucide-react';
import {
  BenchmarkReport,
  BenchmarkScale,
  DriveInfo,
  SortingRules,
} from '../types';
import { runFullStressBenchmark } from '../utils/stressAndBenchmark';

interface StressBenchmarkViewProps {
  rules: SortingRules;
  drives: DriveInfo[];
  onLoadSyntheticBatch: (count: number) => void;
}

const SCALES: BenchmarkScale[] = [1000, 2500, 5000];

export const StressBenchmarkView: React.FC<StressBenchmarkViewProps> = ({
  rules,
  drives,
  onLoadSyntheticBatch,
}) => {
  const [scale, setScale] = useState<BenchmarkScale>(5000);
  const [isRunning, setIsRunning] = useState(false);
  const [progressStage, setProgressStage] = useState<string>('');
  const [progressPct, setProgressPct] = useState<number>(0);
  const [report, setReport] = useState<BenchmarkReport | null>(null);

  const handleRunSuite = async () => {
    setIsRunning(true);
    setProgressStage('Initializing stress harness...');
    setProgressPct(4);
    try {
      const result = await runFullStressBenchmark(scale, rules, drives, {
        onProgress: (stage, pct) => {
          setProgressStage(stage);
          setProgressPct(pct);
        },
      });
      setReport(result);
    } finally {
      setIsRunning(false);
    }
  };

  const maxStageMs = report
    ? Math.max(1, ...report.stages.map((s) => s.durationMs))
    : 1;

  return (
    <div className="space-y-6">
      {/* Control Toolbar */}
      <section className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Stress Test &amp; End-to-End Audit Suite
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Benchmarks real Web Crypto SHA-256 hashing, 4-column sorting, non-C: Space Guard checks, collision safety, and Windows 11 ZIP CRC-32 generation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
              {SCALES.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={isRunning}
                  onClick={() => setScale(s)}
                  className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    scale === s
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {s.toLocaleString()} files
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={isRunning}
              onClick={() => onLoadSyntheticBatch(1000)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Database className="w-3.5 h-3.5" />
              <span>Load 1,000 Test Files to Scanner</span>
            </button>

            <button
              type="button"
              disabled={isRunning}
              onClick={handleRunSuite}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0067C0] hover:bg-[#0056A3] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{isRunning ? 'Running Stress Suite...' : `Run ${scale.toLocaleString()}-File Stress Suite`}</span>
            </button>
          </div>
        </div>

        {isRunning && (
          <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
              <span>{progressStage}</span>
              <span className="font-mono tabular-nums">{progressPct}%</span>
            </div>
            <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
              <div
                className="h-full bg-[#0067C0] dark:bg-[#3B82F6] transition-all duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
      </section>

      {!report ? (
        <section className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-3">
          <Activity className="w-8 h-8 text-[#0067C0] dark:text-[#60A5FA] mx-auto" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Ready to benchmark LitDesktop up to 5,000 files
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
            Click <span className="font-medium text-slate-700 dark:text-slate-200">Run {scale.toLocaleString()}-File Stress Suite</span> above to execute live browser Web Crypto SHA-256 digests, path sanitization assertions, collision protection, and Windows 11 ZIP CRC-32 validation.
          </p>
        </section>
      ) : (
        <>
          {/* 4-Column KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>Assertions Verified</span>
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-display tabular-nums">
                  {report.AssertionsPassed} / {report.AssertionsTotal}
                </span>
                <span
                  className={`text-xs font-medium ${
                    report.AssertionsPassed === report.AssertionsTotal
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-[#DC2626] dark:text-red-400'
                  }`}
                >
                  {report.AssertionsPassed === report.AssertionsTotal ? 'All Passed' : 'Failures Found'}
                </span>
              </div>
              <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Scale: {report.scale.toLocaleString()} files
              </div>
            </div>

            <div className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>SHA-256 Throughput</span>
                <Cpu className="w-4 h-4 text-[#0067C0] dark:text-[#60A5FA]" />
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-display tabular-nums">
                  {report.hashThroughputFilesPerSec.toLocaleString()} /s
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {report.hashThroughputMBPerSec} MB/s
                </span>
              </div>
              <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {report.hashedCount.toLocaleString()} digests in {report.hashDurationMs.toFixed(1)} ms
              </div>
            </div>

            <div className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>Duplicate Groups Detected</span>
                <Database className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-display tabular-nums">
                  {report.duplicateGroupsDetected} groups
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  SHA-256 exact
                </span>
              </div>
              <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Cross-filename byte-identical clustering
              </div>
            </div>

            <div className="bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>Total Suite Latency</span>
                <Clock className="w-4 h-4 text-slate-500" />
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-display tabular-nums">
                  {report.totalDurationMs.toFixed(1)} ms
                </span>
              </div>
              <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Completed {new Date(report.ranAt).toLocaleTimeString()}
              </div>
            </div>
          </div>

          {/* Stage Breakdown & Assertions Table */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-4 bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Pipeline Stage Timings
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Wall-clock duration across each stress stage
                </p>
              </div>

              <div className="space-y-3.5">
                {report.stages.map((stage) => {
                  const pct = Math.max(4, Math.min(100, (stage.durationMs / maxStageMs) * 100));
                  return (
                    <div key={stage.label} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-700 dark:text-slate-300 truncate">
                          {stage.label}
                        </span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400 shrink-0">
                          {stage.durationMs.toFixed(1)} ms
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
                        <div
                          className="h-full bg-[#0067C0] dark:bg-[#3B82F6]"
                          style={{ width: `${pct.toFixed(1)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="lg:col-span-8 bg-white dark:bg-[#161F30] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Audit Assertion Ledger
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Automated correctness verification across core rules, safety guards, and Win11 scripts
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 pl-5 pr-3">Status</th>
                      <th className="py-2.5 pr-3">Area</th>
                      <th className="py-2.5 pr-3">Assertion &amp; Verification Detail</th>
                      <th className="py-2.5 pr-5 text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                    {report.assertions.map((item) => (
                      <tr
                        key={item.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 font-medium ${
                              item.passed
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-[#DC2626] dark:text-red-400'
                            }`}
                          >
                            {item.passed ? (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{item.passed ? 'Pass' : 'Fail'}</span>
                          </span>
                        </td>
                        <td className="py-3 pr-3 text-slate-600 dark:text-slate-300 whitespace-nowrap font-medium">
                          {item.category}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {item.title}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 break-all mt-0.5">
                            {item.detail}
                          </div>
                        </td>
                        <td className="py-3 pr-5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {item.durationMs.toFixed(1)} ms
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
};
