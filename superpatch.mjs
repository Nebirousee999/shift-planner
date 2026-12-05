// superpatch.mjs
// Правка: Прокрутка всего месяца целиком (шапка + все недели в одном контейнере), фиксация правого столбца.

import { readFileSync, writeFileSync, existsSync } from "fs";
import { resolve } from "path";

const normalizeLF = (s) => s.replace(/\r\n/g, "\n");

function patchFile(relPath, replacements) {
  const filePath = resolve(process.cwd(), relPath);
  if (!existsSync(filePath)) {
    console.error(`✗ Файл не найден: ${relPath}`);
    process.exit(1);
  }

  const raw = readFileSync(filePath, "utf8");
  const hadCRLF = raw.includes("\r\n");
  let content = normalizeLF(raw);
  let applied = 0;

  for (const [from, to] of replacements) {
    const fromN = normalizeLF(from);
    const toN = normalizeLF(to);
    if (!content.includes(fromN)) {
      console.error(`✗ Паттерн не найден в ${relPath}:`);
      console.error("---");
      console.error(from);
      console.error("---");
      process.exit(1);
    }
    content = content.replace(fromN, toN);
    applied++;
  }

  const finalContent = hadCRLF ? content.replace(/\n/g, "\r\n") : content;
  writeFileSync(filePath, finalContent, "utf8");
  console.log(`✓ ${relPath} — применено замен: ${applied}`);
}

patchFile("frontend/src/pages/CalculatorPage.tsx", [
  [
    `            <div className="flex w-full bg-slate-50 border-b border-slate-200">
              <div className="flex-1 overflow-x-auto min-w-0 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                <div className="min-w-[700px] grid grid-cols-7">
                  {WEEKDAYS_RU.map((d, i) => (
                    <div key={d} className={\`py-3 text-center text-xs font-bold uppercase tracking-wider \${i >= 5 ? "text-slate-400" : "text-slate-600"}\`}>
                      {d}
                    </div>
                  ))}
                </div>
              </div>
              <div className="w-[45px] sm:w-[120px] shrink-0 py-3 text-center text-[10px] sm:text-xs font-bold text-slate-600 border-l border-slate-200 uppercase tracking-wider bg-slate-50 flex items-center justify-center leading-tight">
                Итого<br/>за нед.
              </div>
            </div>

            <div className="flex-1 flex flex-col bg-slate-200 gap-px">
              {weeks.map((week, wIdx) => {
                let weekShifts = 0;
                let weekHours = 0;
                
                week.forEach(dayObj => {
                  const workingEmps = getWorkingEmployees(dayObj.date);
                  workingEmps.forEach(emp => {
                    weekShifts += 1;
                    const s = getShiftForDay(emp, isNightDayFor(emp, dayObj.date));
                    weekHours += getShiftHours(s.start, s.end);
                  });
                });
                weekHours = Math.round(weekHours * 10) / 10;

                return (
                  <div key={wIdx} className="flex w-full flex-1">
                    <div className="flex-1 overflow-x-auto min-w-0 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                      <div className="min-w-[700px] h-full grid grid-cols-7">
                        {week.map((dayObj, i) => {
                          const { date, isOtherMonth } = dayObj;
                          const workingEmps = getWorkingEmployees(date);
                          const isToday = date.toDateString() === today.toDateString();
                          const isHoliday = getHolidays(date.getFullYear()).includes(date.toISOString().slice(0, 10));

                          return (
                            <div 
                              key={i} 
                              onClick={() => {
                                if (!isOtherMonth && workingEmps.length > 0) {
                                  setSelectedDayInfo({ date, emps: workingEmps });
                                }
                              }}
                              className={\`relative flex flex-col transition-all min-h-[130px] sm:min-h-[110px] group border-r border-slate-200/80 last:border-r-0 \${isOtherMonth ? "opacity-40 bg-slate-50" : "cursor-pointer hover:ring-2 hover:ring-brand-500 hover:z-10 hover:shadow-lg"} \${isHoliday && !isOtherMonth ? "ring-2 ring-rose-500" : ""}\`}
                            >
                          {isHoliday && !isOtherMonth && (
                  <div className="absolute inset-0 pointer-events-none z-[5]" 
                       style={{ backgroundImage: "repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(225, 29, 72, 0.25) 10px, rgba(225, 29, 72, 0.25) 20px)" }} />
                )}
                <div className="absolute top-1.5 left-1.5 z-20">
                            <span className={\`text-sm \${workingEmps.length > 0 ? "text-white font-bold drop-shadow-md" : isHoliday ? "text-rose-600 font-bold" : isToday && !isOtherMonth ? "bg-brand-600 text-white w-6 h-6 rounded-full flex items-center justify-center -ml-1 -mt-0.5" : "text-slate-900 font-medium"}\`}>
                              {date.getDate()}
                            </span>
                          </div>

                          <div className="flex-1 flex flex-col w-full h-full pointer-events-none">
                            {workingEmps.length === 0 ? (
                              <div className="flex-1 bg-white"></div>
                            ) : (
                              workingEmps.map(emp => (
                                <div 
                                  key={emp.id} 
                                  className="flex-1 w-full flex items-center justify-center pt-5 pb-1"
                                  style={{ backgroundColor: emp.color, filter: isNightDayFor(emp, date) ? "brightness(0.6) saturate(0.7)" : undefined }}
                                >
                                  <span className="text-[11px] font-semibold text-white drop-shadow-md">
                                    {(() => { const nd = isNightDayFor(emp, date); const s = getShiftForDay(emp, nd); return <>{nd ? "🌙 " : ""}{s.start}–{s.end}</>; })()}
                                  </span>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      );
                        })}
                      </div>
                    </div>
                    
                    <div className="w-[45px] sm:w-[120px] shrink-0 bg-slate-50 border-l border-slate-200 px-0.5 py-1 sm:p-2 flex flex-col justify-center items-center text-center">
                      <div className="text-[10px] sm:text-sm font-bold text-slate-900 whitespace-nowrap">{weekShifts} см.</div>
                      <div className="text-[9px] sm:text-xs text-slate-500 mt-0.5 sm:mt-1 whitespace-nowrap">{weekHours} ч.</div>
                    </div>
                  </div>
                );
              })}
            </div>`,
    `            <div className="flex-1 w-full overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
              <div className="min-w-[700px] flex flex-col">
                <div className="flex bg-slate-50 border-b border-slate-200">
                  <div className="flex-1 grid grid-cols-7">
                    {WEEKDAYS_RU.map((d, i) => (
                      <div key={d} className={\`py-3 text-center text-xs font-bold uppercase tracking-wider \${i >= 5 ? "text-slate-400" : "text-slate-600"}\`}>
                        {d}
                      </div>
                    ))}
                  </div>
                  <div className="w-[45px] sm:w-[120px] shrink-0 sticky right-0 bg-slate-50 border-l border-slate-200 flex items-center justify-center shadow-[-4px_0_6px_-4px_rgba(0,0,0,0.1)] z-20 py-3 text-center text-[10px] sm:text-xs font-bold text-slate-600 uppercase tracking-wider leading-tight">
                    Итого<br/>за нед.
                  </div>
                </div>

                <div className="flex-1 flex flex-col bg-slate-200 gap-px">
                  {weeks.map((week, wIdx) => {
                    let weekShifts = 0;
                    let weekHours = 0;
                    
                    week.forEach(dayObj => {
                      const workingEmps = getWorkingEmployees(dayObj.date);
                      workingEmps.forEach(emp => {
                        weekShifts += 1;
                        const s = getShiftForDay(emp, isNightDayFor(emp, dayObj.date));
                        weekHours += getShiftHours(s.start, s.end);
                      });
                    });
                    weekHours = Math.round(weekHours * 10) / 10;

                    return (
                      <div key={wIdx} className="flex w-full flex-1 bg-white">
                        <div className="flex-1 grid grid-cols-7">
                          {week.map((dayObj, i) => {
                            const { date, isOtherMonth } = dayObj;
                            const workingEmps = getWorkingEmployees(date);
                            const isToday = date.toDateString() === today.toDateString();
                            const isHoliday = getHolidays(date.getFullYear()).includes(date.toISOString().slice(0, 10));

                            return (
                              <div 
                                key={i} 
                                onClick={() => {
                                  if (!isOtherMonth && workingEmps.length > 0) {
                                    setSelectedDayInfo({ date, emps: workingEmps });
                                  }
                                }}
                                className={\`relative flex flex-col transition-all min-h-[130px] sm:min-h-[110px] group border-r border-slate-200/80 last:border-r-0 \${isOtherMonth ? "opacity-40 bg-slate-50" : "cursor-pointer hover:ring-2 hover:ring-brand-500 hover:z-10 hover:shadow-lg"} \${isHoliday && !isOtherMonth ? "ring-2 ring-rose-500" : ""}\`}
                              >
                                {isHoliday && !isOtherMonth && (
                                  <div className="absolute inset-0 pointer-events-none z-[5]" style={{ backgroundImage: "repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(225, 29, 72, 0.25) 10px, rgba(225, 29, 72, 0.25) 20px)" }} />
                                )}
                                <div className="absolute top-1.5 left-1.5 z-20">
                                  <span className={\`text-sm \${workingEmps.length > 0 ? "text-white font-bold drop-shadow-md" : isHoliday ? "text-rose-600 font-bold" : isToday && !isOtherMonth ? "bg-brand-600 text-white w-6 h-6 rounded-full flex items-center justify-center -ml-1 -mt-0.5" : "text-slate-900 font-medium"}\`}>
                                    {date.getDate()}
                                  </span>
                                </div>

                                <div className="flex-1 flex flex-col w-full h-full pointer-events-none">
                                  {workingEmps.length === 0 ? (
                                    <div className="flex-1 bg-white"></div>
                                  ) : (
                                    workingEmps.map(emp => (
                                      <div 
                                        key={emp.id} 
                                        className="flex-1 w-full flex items-center justify-center pt-5 pb-1"
                                        style={{ backgroundColor: emp.color, filter: isNightDayFor(emp, date) ? "brightness(0.6) saturate(0.7)" : undefined }}
                                      >
                                        <span className="text-[11px] font-semibold text-white drop-shadow-md">
                                          {(() => { const nd = isNightDayFor(emp, date); const s = getShiftForDay(emp, nd); return <>{nd ? "🌙 " : ""}{s.start}–{s.end}</>; })()}
                                        </span>
                                      </div>
                                    ))
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        
                        <div className="w-[45px] sm:w-[120px] shrink-0 sticky right-0 bg-slate-50 border-l border-slate-200 flex flex-col justify-center items-center shadow-[-4px_0_6px_-4px_rgba(0,0,0,0.1)] z-10 px-0.5 py-2 text-center">
                          <div className="text-[10px] sm:text-sm font-bold text-slate-900 whitespace-nowrap">{weekShifts} см.</div>
                          <div className="text-[9px] sm:text-xs text-slate-500 mt-0.5 sm:mt-1 whitespace-nowrap">{weekHours} ч.</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>`
  ]
]);

console.log("\nПравка применена успешно.");