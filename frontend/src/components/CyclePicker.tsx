
import { useState } from "react";
import { CYCLES, type Cycle, type CycleState, type CustomSegment } from "../lib/shiftCalc";

type Props = {
  value: CycleState;
  onChange: (next: CycleState) => void;
};

const DEFAULT_CUSTOM: CustomSegment[] = [
  { days: 2, type: "D" },
  { days: 2, type: "N" },
  { days: 3, type: "O" },
];

export default function CyclePicker({ value, onChange }: Props) {
  const [subTab, setSubTab] = useState<"day" | "night" | "custom">(() => {
    if (value.cycle === "custom") return "custom";
    if (CYCLES[value.cycle]?.pattern) return "night";
    return "day";
  });
  const [activeSegment, setActiveSegment] = useState(0);

  const goCustom = () => {
    setSubTab("custom");
    setActiveSegment(0);
    if (value.cycle !== "custom") {
      onChange({
        ...value,
        cycle: "custom",
        customPattern: value.customPattern ?? DEFAULT_CUSTOM,
        customSegmentsCount: value.customSegmentsCount ?? DEFAULT_CUSTOM.length,
      });
    }
  };

  return (
    <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/50 shadow-sm">
      <div className="flex bg-slate-100 p-1 rounded-lg mb-3">
        <button
          type="button"
          onClick={() => setSubTab("day")}
          className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${subTab === "day" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
        >
          Дневные
        </button>
        <button
          type="button"
          onClick={() => setSubTab("night")}
          className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${subTab === "night" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
        >
          Ночные
        </button>
        <button
          type="button"
          onClick={goCustom}
          className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${subTab === "custom" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
        >
          Своя
        </button>
      </div>

      {subTab !== "custom" ? (
        <div className="grid grid-cols-3 gap-2">
          {Object.entries(CYCLES)
            .filter(([, data]) => (subTab === "day" ? !data.pattern : !!data.pattern))
            .map(([key, data]) => (
              <button
                key={key}
                type="button"
                onClick={() => onChange({ ...value, cycle: key as Cycle })}
                className={`py-2 text-xs text-center font-medium rounded-xl border-2 transition-all ${value.cycle === key ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-200 text-slate-600 hover:border-slate-300"}`}
              >
                {data.label}
              </button>
            ))}
        </div>
      ) : (
        <CustomEditor
          value={value}
          onChange={onChange}
          activeSegment={activeSegment}
          setActiveSegment={setActiveSegment}
        />
      )}
    </div>
  );
}

function CustomEditor({
  value,
  onChange,
  activeSegment,
  setActiveSegment,
}: {
  value: CycleState;
  onChange: (next: CycleState) => void;
  activeSegment: number;
  setActiveSegment: (idx: number) => void;
}) {
  const pattern = value.customPattern ?? DEFAULT_CUSTOM;
  const count = value.customSegmentsCount ?? pattern.length;

  const updateSegment = (idx: number, patch: Partial<CustomSegment>) => {
    const next = [...pattern];
    next[idx] = { ...next[idx], ...patch };
    onChange({ ...value, customPattern: next, cycle: "custom" });
  };

  return (
    <div className="space-y-3 mt-1">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-medium text-slate-700">Колич разделов</label>
        <input
          type="number"
          min="1"
          max="10"
          value={count}
          onChange={(e) => {
            const newCount = Math.max(1, parseInt(e.target.value) || 1);
            const next = [...pattern];
            while (next.length < newCount) next.push({ days: 1, type: "D" });
            onChange({
              ...value,
              customSegmentsCount: newCount,
              customPattern: next.slice(0, newCount),
              cycle: "custom",
            });
            if (activeSegment >= newCount) setActiveSegment(0);
          }}
          className="!w-20 !py-1 !px-2 !text-sm text-center border border-slate-300 rounded-lg outline-none focus:border-brand-500"
        />
      </div>

      <div className="grid grid-cols-4 gap-2">
        {Array.from({ length: count }).map((_, i) => {
          const seg = pattern[i] ?? { days: 1, type: "D" as const };
          const isActive = activeSegment === i;
          let bg = "bg-white text-slate-700 border-slate-200 hover:border-slate-300";
          let typeText = "День";
          if (seg.type === "N") {
            bg = isActive
              ? "bg-slate-700 text-white border-slate-900 shadow-sm"
              : "bg-slate-100 text-slate-600 border-slate-200";
            typeText = "Ночь";
          } else if (seg.type === "O") {
            bg = isActive
              ? "bg-emerald-100 text-emerald-800 border-emerald-500 shadow-sm"
              : "bg-emerald-50 text-emerald-700 border-emerald-200";
            typeText = "Выходной";
          } else {
            bg = isActive
              ? "bg-blue-50 text-blue-700 border-brand-500 shadow-sm"
              : "bg-white text-slate-700 border-slate-200";
          }
          return (
            <button
              key={i}
              type="button"
              onClick={() => setActiveSegment(i)}
              className={`aspect-square flex flex-col items-center justify-center p-1 rounded-xl border-2 transition-all ${bg}`}
            >
              <span className="font-bold text-lg leading-none mb-1">{seg.days}</span>
              <span className="text-[10px] font-medium leading-none truncate w-full text-center">
                {typeText}
              </span>
            </button>
          );
        })}
      </div>

      {pattern[activeSegment] && (
        <div className="bg-white border border-slate-200 p-3 rounded-xl space-y-3 shadow-sm">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Колич дней
            </label>
            <input
              type="number"
              min="1"
              value={pattern[activeSegment].days}
              onChange={(e) =>
                updateSegment(activeSegment, {
                  days: Math.max(1, parseInt(e.target.value) || 1),
                })
              }
              className="!w-32 !py-2 !px-3 !text-sm border border-slate-300 rounded-lg outline-none focus:border-brand-500 bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Тип
            </label>
            <select
              value={pattern[activeSegment].type}
              onChange={(e) =>
                updateSegment(activeSegment, {
                  type: e.target.value as "D" | "N" | "O",
                })
              }
              className="!w-32 !py-2 !px-3 !text-sm rounded-lg border border-slate-300 outline-none focus:border-brand-500 bg-white"
            >
              <option value="D">Дневной</option>
              <option value="N">Ночной</option>
              <option value="O">Выходной</option>
            </select>
          </div>
        </div>
      )}
    </div>
  );
}
