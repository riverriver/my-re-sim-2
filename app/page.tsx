"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, BarChart, Bar, ComposedChart } from 'recharts';
import { Calculator, ChevronDown, ChevronUp, Info } from 'lucide-react';

// --- 定数・初期設定 (Source 2: 耐用年数リストより) ---
const STRUCTURE_DATA = {
  rc: { label: 'RC造', life: 47, costPerSqm: 20 },
  src: { label: 'SRC造', life: 47, costPerSqm: 20 },
  steel: { label: '鉄骨造', life: 34, costPerSqm: 18 },
  wood: { label: '木造', life: 22, costPerSqm: 13 },
};

// 初期値 (Source 1: 下新庄のデータを参考)
const INITIAL_STATE = {
  price: 1970, // 万円
  rentMonthly: 7.75, // 万円
  area: 30, // m2
  structure: 'rc', // 構造
  buildYear: 15, // 築年数
  myFund: 100, // 自己資金 (万円)
  interestRate: 1.45, // %
  loanYears: 35, // 年
  rentDeclineRate: 0.5, // 家賃下落率 %/年
  vacancyRate: 5.0, // 空室率 %
  opexRate: 15.0, // 管理・修繕・固都税などの経費率合計 % (Source 1より概算)
  taxRate: 33.0, // 実効税率 %
};

export default function RealEstateSimulator() {
  const [inputs, setInputs] = useState(INITIAL_STATE);
  const [isOpenInput, setIsOpenInput] = useState(true);

  // --- 計算ロジック (Source 3: Simulation Logicの移植) ---
  const simulation = useMemo(() => {
    const data = [];
    const loanAmount = inputs.price - inputs.myFund;
    
    // PMT計算 (月額返済額)
    const monthlyRate = inputs.interestRate / 100 / 12;
    const numPayments = inputs.loanYears * 12;
    const monthlyPayment = (loanAmount * 10000 * monthlyRate * Math.pow(1 + monthlyRate, numPayments)) / (Math.pow(1 + monthlyRate, numPayments) - 1);
    const annualDebtService = monthlyPayment * 12;

    // 減価償却計算の準備
    // 建物比率などの簡易ロジック (Source 1の比率を参考に設定)
    const buildingRatio = 0.6; 
    const equipmentRatio = 0.3; // 建物価格のうち設備の割合
    const structureCost = inputs.price * 10000 * buildingRatio * (1 - equipmentRatio);
    const equipmentCost = inputs.price * 10000 * buildingRatio * equipmentRatio;
    
    // 耐用年数残存計算 (簡便法)
    const statLife = STRUCTURE_DATA[inputs.structure as keyof typeof STRUCTURE_DATA].life;
    const equipLife = 15; // 設備は一律15年とする(Source 1参考)
    
    // 中古耐用年数 = (法定 - 築) + 築*0.2
    let structureLifeLeft = Math.max(2, Math.floor((statLife - inputs.buildYear) + inputs.buildYear * 0.2));
    let equipmentLifeLeft = Math.max(2, Math.floor((equipLife - inputs.buildYear) + inputs.buildYear * 0.2));

    let loanBalance = loanAmount * 10000;
    let accumulatedCashFlow = -inputs.myFund * 10000;

    for (let year = 1; year <= 35; year++) {
      // 1. 収入計算 (下落率適用)
      const declineFactor = Math.pow(1 - inputs.rentDeclineRate / 100, year - 1);
      const potentialRent = inputs.rentMonthly * 10000 * 12 * declineFactor;
      const effectiveRent = potentialRent * (1 - inputs.vacancyRate / 100);

      // 2. 支出計算
      const operatingExpenses = potentialRent * (inputs.opexRate / 100);
      
      // 3. ローン利息計算
      const interestPayment = loanBalance * (inputs.interestRate / 100);
      const principalPayment = annualDebtService - interestPayment;
      
      // ローン完済チェック
      let actualDebtService = annualDebtService;
      if (loanBalance <= 0) {
        actualDebtService = 0;
        loanBalance = 0;
      } else if (loanBalance < principalPayment) {
         // 最終回調整などは簡易的に処理
      }

      // 4. 減価償却費
      let depreciation = 0;
      if (year <= structureLifeLeft) depreciation += structureCost / structureLifeLeft;
      if (year <= equipmentLifeLeft) depreciation += equipmentCost / equipmentLifeLeft;

      // 5. 税金計算
      // 不動産所得 = 収入 - 経費 - 利息 - 減価償却
      const taxableIncome = effectiveRent - operatingExpenses - interestPayment - depreciation;
      const tax = taxableIncome > 0 ? taxableIncome * (inputs.taxRate / 100) : 0;

      // 6. 手残り (税引後CF) = 収入 - 経費 - 返済 - 税金
      const cashFlowAfterTax = effectiveRent - operatingExpenses - actualDebtService - tax;

      accumulatedCashFlow += cashFlowAfterTax;
      loanBalance -= principalPayment;

      data.push({
        year,
        income: Math.round(effectiveRent / 10000),
        cashFlow: Math.round(cashFlowAfterTax / 10000),
        accumulated: Math.round(accumulatedCashFlow / 10000),
        loanBalance: Math.round(loanBalance / 10000),
        depreciation: Math.round(depreciation / 10000),
        tax: Math.round(tax / 10000),
        profit: Math.round(taxableIncome / 10000),
      });

      if (year === inputs.loanYears) loanBalance = 0;
    }

    // 指標計算 (初年度ベース)
    const y1 = data[0];
    const grossYield = ((inputs.rentMonthly * 12) / inputs.price) * 100;
    const roi = (y1.cashFlow / inputs.myFund) * 100;
    
    return { data, metrics: { grossYield, roi, firstYearCF: y1.cashFlow } };
  }, [inputs]);

  // 入力ハンドラ
  const handleChange = (key: string, val: string | number) => {
    setInputs(prev => ({ ...prev, [key]: Number(val) }));
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-20 text-gray-800 font-sans">
      {/* Header */}
      <header className="bg-blue-600 text-white p-4 shadow-md sticky top-0 z-10">
        <div className="max-w-3xl mx-auto flex justify-between items-center">
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Calculator size={20} />
            不動産投資シミュレーター
          </h1>
          <div className="text-xs bg-blue-700 px-2 py-1 rounded">
            Simulated by Gemini
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-4 space-y-6">
        
        {/* 重要指標カード (Summary) */}
        <div className="grid grid-cols-3 gap-2">
          <CardMetric label="表面利回り" value={simulation.metrics.grossYield.toFixed(2)} unit="%" />
          <CardMetric label="初年度CF" value={simulation.metrics.firstYearCF} unit="万円" highlight />
          <CardMetric label="自己資金回収" value={simulation.metrics.roi.toFixed(1)} unit="%" />
        </div>

        {/* グラフエリア */}
        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
          <h2 className="text-sm font-bold text-gray-500 mb-4">累積キャッシュフロー推移</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={simulation.data} margin={{top: 5, right: 5, bottom: 5, left: -20}}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="year" tick={{fontSize: 10}} />
                <YAxis yAxisId="left" tick={{fontSize: 10}} />
                <Tooltip 
                  contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'}}
                  formatter={(value: any) => [`${value}万円`, '']}
                />
                <Legend iconType="circle" />
                <Bar yAxisId="left" dataKey="cashFlow" name="単年度CF" fill="#93C5FD" barSize={10} />
                <Line yAxisId="left" type="monotone" dataKey="accumulated" name="累積CF" stroke="#2563EB" strokeWidth={3} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 入力フォーム (Collapsible) */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <button 
            onClick={() => setIsOpenInput(!isOpenInput)}
            className="w-full flex justify-between items-center p-4 bg-gray-50 hover:bg-gray-100 transition"
          >
            <span className="font-bold text-gray-700">条件設定</span>
            {isOpenInput ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
          </button>
          
          {isOpenInput && (
            <div className="p-4 space-y-6">
              {/* 基本情報 */}
              <section>
                <h3 className="text-xs font-bold text-gray-400 uppercase mb-3">物件情報</h3>
                <div className="grid grid-cols-2 gap-4">
                  <InputGroup label="物件価格 (万円)" value={inputs.price} onChange={v => handleChange('price', v)} />
                  <InputGroup label="満室家賃 (万円)" value={inputs.rentMonthly} onChange={v => handleChange('rentMonthly', v)} step={0.1} />
                  <div className="col-span-1">
                    <label className="block text-xs font-medium text-gray-500 mb-1">構造</label>
                    <select 
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                      value={inputs.structure}
                      onChange={(e) => setInputs({...inputs, structure: e.target.value})}
                    >
                      {Object.entries(STRUCTURE_DATA).map(([k, v]) => (
                        <option key={k} value={k}>{v.label}</option>
                      ))}
                    </select>
                  </div>
                  <InputGroup label="築年数 (年)" value={inputs.buildYear} onChange={v => handleChange('buildYear', v)} />
                </div>
              </section>

              <hr className="border-gray-100" />

              {/* 融資条件 */}
              <section>
                <h3 className="text-xs font-bold text-gray-400 uppercase mb-3">融資・自己資金</h3>
                <div className="grid grid-cols-2 gap-4">
                  <InputGroup label="自己資金 (万円)" value={inputs.myFund} onChange={v => handleChange('myFund', v)} />
                  <InputGroup label="金利 (%)" value={inputs.interestRate} onChange={v => handleChange('interestRate', v)} step={0.01} />
                  <InputGroup label="借入期間 (年)" value={inputs.loanYears} onChange={v => handleChange('loanYears', v)} />
                </div>
              </section>

              <hr className="border-gray-100" />

              {/* 詳細パラメータ */}
              <section>
                <h3 className="text-xs font-bold text-gray-400 uppercase mb-3">詳細パラメータ</h3>
                <div className="grid grid-cols-3 gap-3">
                  <InputGroup label="空室率 (%)" value={inputs.vacancyRate} onChange={v => handleChange('vacancyRate', v)} />
                  <InputGroup label="経費率 (%)" value={inputs.opexRate} onChange={v => handleChange('opexRate', v)} />
                  <InputGroup label="税率 (%)" value={inputs.taxRate} onChange={v => handleChange('taxRate', v)} />
                </div>
              </section>
            </div>
          )}
        </div>

        {/* 詳細テーブル (デッドクロス確認用) */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <h2 className="text-sm font-bold text-gray-500 mb-4 flex items-center gap-2">
            収支詳細
            <span className="text-[10px] bg-red-100 text-red-600 px-2 py-0.5 rounded-full">デッドクロス注意</span>
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right whitespace-nowrap">
              <thead className="bg-gray-50 text-gray-500 text-xs">
                <tr>
                  <th className="p-2 text-left">年</th>
                  <th className="p-2">CF(税引後)</th>
                  <th className="p-2">税引前利益</th>
                  <th className="p-2">減価償却</th>
                  <th className="p-2">借入残高</th>
                </tr>
              </thead>
              <tbody>
                {simulation.data.map((row) => (
                  <tr key={row.year} className="border-b border-gray-50 hover:bg-blue-50">
                    <td className="p-2 text-left text-gray-600">{row.year}年目</td>
                    <td className={`p-2 font-bold ${row.cashFlow < 0 ? 'text-red-500' : 'text-gray-800'}`}>
                      {row.cashFlow}
                    </td>
                    <td className="p-2 text-gray-600">{row.profit}</td>
                    <td className="p-2 text-gray-400">{row.depreciation}</td>
                    <td className="p-2 text-gray-400">{row.loanBalance}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

      </main>
    </div>
  );
}

// --- UI Components ---

const CardMetric = ({ label, value, unit, highlight = false }: { label: string, value: string | number, unit: string, highlight?: boolean }) => (
  <div className={`flex flex-col items-center justify-center p-3 rounded-xl border ${highlight ? 'bg-blue-50 border-blue-200' : 'bg-white border-gray-100 shadow-sm'}`}>
    <span className="text-[10px] text-gray-500 mb-1">{label}</span>
    <span className={`text-lg font-bold ${highlight ? 'text-blue-600' : 'text-gray-800'}`}>
      {value}<span className="text-xs font-normal ml-0.5">{unit}</span>
    </span>
  </div>
);

const InputGroup = ({ label, value, onChange, step = 1 }: { label: string, value: number, onChange: (val: string) => void, step?: number }) => (
  <div>
    <label className="block text-xs font-medium text-gray-500 mb-1">{label}</label>
    <input
      type="number"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      step={step}
      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-gray-700 focus:ring-2 focus:ring-blue-500 outline-none transition"
    />
  </div>
);