import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Cloud,
  Code2,
  Database,
  Loader2,
  Server,
  ShieldCheck,
} from 'lucide-react';
import type { SolverStageLog } from '../types/seating';

interface AwsWorkflowPanelProps {
  stages: SolverStageLog[];
  engineMode: 'aws' | 'local';
  awsConfigured: boolean;
  lastExecutionId: string | null;
  totalDurationMs: number | null;
}

const DEFAULT_STAGES: SolverStageLog[] = [
  { stage: 'ValidateGuests', label: 'Validate Guests', status: 'pending', startedAt: null, completedAt: null, durationMs: 0, message: 'Checks IDs, active & reserve capacities, family integrity.' },
  { stage: 'CheckConstraints', label: 'Check Constraints', status: 'pending', startedAt: null, completedAt: null, durationMs: 0, message: 'Locks VIPs, verifies zone rules, flags contradictions.' },
  { stage: 'OptimizeSeating', label: 'Optimize Seating', status: 'pending', startedAt: null, completedAt: null, durationMs: 0, message: 'Deterministic MRV greedy + bounded backtracking solver.' },
  { stage: 'GenerateSummary', label: 'Generate Summary', status: 'pending', startedAt: null, completedAt: null, durationMs: 0, message: 'Independent post-solve verification & before/after diff.' },
];

export function AwsWorkflowPanel({
  stages,
  engineMode,
  awsConfigured,
  lastExecutionId,
  totalDurationMs,
}: AwsWorkflowPanelProps) {
  const [showInfra, setShowInfra] = useState(false);
  const displayStages = stages.length === 4 ? stages : DEFAULT_STAGES;

  return (
    <section
      id="aws"
      className="scroll-mt-24 px-4 sm:px-6 lg:px-8 py-14 max-w-[1380px] mx-auto"
    >
      <div className="rounded-3xl border border-white/12 bg-[#131512] p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A6FF36]">
              AWS Step Functions Engine
            </p>
            <h2 className="mt-1.5 font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-bold text-[#F5F7F2]">
              4-Stage Optimization Pipeline
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-[#0C0E0B] px-3.5 py-2 text-xs font-medium text-[#F5F7F2]/85">
              {engineMode === 'aws' && awsConfigured ? (
                <>
                  <Cloud className="h-3.5 w-3.5 text-[#A6FF36]" />
                  <span>Live AWS Step Functions</span>
                </>
              ) : (
                <>
                  <Server className="h-3.5 w-3.5 text-amber-400" />
                  <span>Local Demo Engine (AWS SAM Ready)</span>
                </>
              )}
            </span>
            {lastExecutionId && (
              <span className="font-[family-name:var(--font-mono)] text-xs text-[#F5F7F2]/55 tabular-nums">
                {lastExecutionId}
                {totalDurationMs !== null ? ` · ${totalDurationMs}ms` : ''}
              </span>
            )}
          </div>
        </div>

        {/* Connected 4-node pipeline visualization */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-4 gap-4 relative">
          {displayStages.map((s, idx) => {
            const isCompleted = s.status === 'completed';
            const isRunning = s.status === 'running';
            const isFailed = s.status === 'failed';

            return (
              <div key={s.stage} className="relative flex flex-col">
                <div
                  className={`h-full rounded-2xl border p-5 transition-colors ${
                    isRunning
                      ? 'border-[#A6FF36] bg-[#1d2712] shadow-[0_0_24px_rgba(166,255,54,0.18)]'
                      : isCompleted
                        ? 'border-[#A6FF36]/45 bg-[#171d12]'
                        : isFailed
                          ? 'border-red-500/50 bg-red-500/10'
                          : 'border-white/10 bg-[#0D0F0C]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-[family-name:var(--font-mono)] text-[11px] font-medium text-[#F5F7F2]/50 tabular-nums">
                      0{idx + 1} · Lambda
                    </span>
                    {isCompleted && <CheckCircle2 className="h-4 w-4 text-[#A6FF36]" />}
                    {isRunning && <Loader2 className="h-4 w-4 text-[#A6FF36] animate-spin" />}
                    {isFailed && <AlertCircle className="h-4 w-4 text-red-400" />}
                    {s.status === 'pending' && <Clock className="h-4 w-4 text-[#F5F7F2]/35" />}
                  </div>

                  <h3 className="mt-3 font-[family-name:var(--font-display)] text-base font-bold text-[#F5F7F2]">
                    {s.label}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#F5F7F2]/65">
                    {s.message}
                  </p>

                  <div className="mt-4 pt-3 border-t border-white/[0.06] flex items-center justify-between text-[11px] font-[family-name:var(--font-mono)] tabular-nums text-[#F5F7F2]/50">
                    <span>{s.durationMs > 0 ? `${s.durationMs}ms` : 'Ready'}</span>
                    <span>
                      {s.completedAt
                        ? new Date(s.completedAt).toLocaleTimeString([], {
                            hour12: false,
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })
                        : '—'}
                    </span>
                  </div>
                </div>

                {idx < 3 && (
                  <ChevronRight
                    aria-hidden="true"
                    className={`hidden md:block absolute -right-3 top-1/2 -translate-y-1/2 z-10 h-5 w-5 ${
                      isCompleted ? 'text-[#A6FF36]' : 'text-[#F5F7F2]/25'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Cloud architecture summary & toggleable SAM / ASL blueprint preview */}
        <div className="mt-8 pt-6 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-5 text-xs text-[#F5F7F2]/62">
            <span className="inline-flex items-center gap-1.5"><Cloud className="h-3.5 w-3.5 text-[#A6FF36]" /> API Gateway</span>
            <span className="inline-flex items-center gap-1.5"><Code2 className="h-3.5 w-3.5 text-[#A6FF36]" /> Python 3.12 Lambdas</span>
            <span className="inline-flex items-center gap-1.5"><Database className="h-3.5 w-3.5 text-[#A6FF36]" /> DynamoDB State</span>
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-[#A6FF36]" /> CloudWatch Metrics</span>
          </div>

          <button
            type="button"
            onClick={() => setShowInfra((v) => !v)}
            className="text-xs font-semibold text-[#A6FF36] hover:text-[#E1FF9B] transition-colors cursor-pointer self-start sm:self-auto"
          >
            {showInfra ? 'Hide AWS Infrastructure Blueprint' : 'Inspect AWS SAM & ASL Files'}
          </button>
        </div>

        {showInfra && (
          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-[family-name:var(--font-mono)]">
            <div className="rounded-2xl border border-white/10 bg-[#0B0C0A] p-4">
              <p className="text-[#A6FF36] font-semibold mb-2">aws/template.yaml (AWS SAM)</p>
              <pre className="text-[#F5F7F2]/70 whitespace-pre-wrap leading-relaxed overflow-x-auto">{`Resources:
  SeatSutraApi: AWS::Serverless::Api
  ValidateGuestsFn: AWS::Serverless::Function (python3.12)
  CheckConstraintsFn: AWS::Serverless::Function (python3.12)
  OptimizeSeatingFn: AWS::Serverless::Function (python3.12)
  GenerateSummaryFn: AWS::Serverless::Function (python3.12)
  SeatingStateMachine: AWS::Serverless::StateMachine
  SeatingStateTable: AWS::DynamoDB::Table`}</pre>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0B0C0A] p-4">
              <p className="text-[#A6FF36] font-semibold mb-2">aws/statemachine/seatsutra.asl.json</p>
              <pre className="text-[#F5F7F2]/70 whitespace-pre-wrap leading-relaxed overflow-x-auto">{`StartAt: "ValidateGuests"
States:
  ValidateGuests  -> Next: "CheckConstraints"
  CheckConstraints -> Next: "OptimizeSeating"
  OptimizeSeating -> Next: "GenerateSummary"
  GenerateSummary -> End: true`}</pre>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
