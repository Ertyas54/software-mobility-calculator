import React, { useState } from 'react'
import {
  RadarChart as RechartsRadarChart,
  PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  Radar, Legend, ResponsiveContainer, Tooltip,
} from 'recharts'
import { STATE_NAMES, evaluateAll } from '../polynomials'
import { K_DESCRIPTIONS } from '../descriptions'
import { makeDefaultConditions } from '../normalization'

const K_KEYS = Array.from({ length: 12 }, (_, i) => `K${i + 1}`)
const SUB = { 0:'₀',1:'₁',2:'₂',3:'₃',4:'₄',5:'₅',6:'₆',7:'₇',8:'₈',9:'₉' }
function subNum(n) { return String(n).split('').map((d) => SUB[d] ?? d).join('') }
function clamp(v, min, max) { if (!Number.isFinite(v)) return min; return Math.max(min, Math.min(max, v)) }

// Округление времени ВНИЗ (floor) с сохранением нужного числа знаков
function floorT(v, decimals) {
  const f = 10 ** decimals
  return Math.floor(v * f) / f
}
function fmtT(v, decimals = 2) {
  const rounded = floorT(v, decimals)
  const abs = Math.abs(rounded)
  return abs >= 10 ? rounded.toFixed(1) : rounded.toFixed(decimals)
}

// Форматирование ключа K1..K12 -> K₁..K₁₂
function formatK(key) {
  return key.replace(/^K(\d+)$/, (_, n) => `K${subNum(n)}`)
}

export default function RadarChart({
  values, tEnd, conditions: controlledConditions, onConditionsChange,
}) {
  const [t, setT] = useState(0)
  const [showConditions, setShowConditions] = useState(false)
  const [internalConditions, setInternalConditions] = useState(makeDefaultConditions)

  const isControlled = controlledConditions !== undefined
  const conditions = isControlled ? controlledConditions : internalConditions

  function emit(next) {
    if (!isControlled) setInternalConditions(next)
    onConditionsChange?.(next)
  }
  function setCondition(key, v) { emit({ ...conditions, [key]: clamp(v, 0, 1) }) }
  function resetConditions() { emit(makeDefaultConditions()) }

  const step = tEnd >= 20 ? 1 : tEnd >= 5 ? 0.5 : 0.25
  const current = Math.min(t, tEnd)
  const curState = evaluateAll(current, values, tEnd)

  const data = STATE_NAMES.map((label, i) => {
    const key = `K${i + 1}`
    const cond = conditions[key] ?? 0.5
    return {
      key,
      label: formatK(key),
      cond: clamp(cond * 100, 0, 100),
      cur: clamp(curState[key] * 100, 0, 100),
      fullLabel: label,
    }
  })

  // Шесть моментов времени: нормированное время от 0 до 1 с шагом 0.2
  const SNAPSHOT_COUNT = 6
  const snapshots = Array.from({ length: SNAPSHOT_COUNT }, (_, i) => {
    const normTime = i / (SNAPSHOT_COUNT - 1) // 0, 0.2, 0.4, 0.6, 0.8, 1.0
    const realTime = tEnd === 0 ? 0 : tEnd * normTime
    return {
      normTime,
      realTime,
      state: evaluateAll(realTime, values, tEnd),
    }
  })

  return (
    <div className="panel">
      <div className="panel-header">
        <h3>Лепестковая диаграмма</h3>
        <div className="conditions-actions">
          <button
            type="button"
            className={`btn-conditions${showConditions ? ' active' : ''}`}
            onClick={() => setShowConditions((s) => !s)}
          >
            {showConditions ? 'Скрыть условия' : 'Задать условия'}
          </button>
          {showConditions && (
            <button
              type="button" className="btn-conditions reset"
              onClick={resetConditions}
            >
              Сбросить
            </button>
          )}
        </div>
      </div>

      {showConditions && (
        <div className="conditions-grid">
          {K_KEYS.map((key) => (
            <div className="compact-row" key={key}>
              <span className="compact-key">{formatK(key)}</span>
              <input
                className="compact-input" type="number" min={0} max={1} step={0.01}
                value={conditions[key] ?? 0.5}
                onChange={(e) => setCondition(key, parseFloat(e.target.value))}
              />
              <span className="compact-desc" title={K_DESCRIPTIONS?.[key]}>
                {K_DESCRIPTIONS?.[key]}
              </span>
            </div>
          ))}
        </div>
      )}

      <div
        className="time-scrub"
        style={{ width: '100%', padding: '0px 100px', paddingTop: '10px' }}
      >
        <span>Момент времени: </span>
        <input
          type="range" min={0} max={tEnd} step={step}
          value={current}
          onChange={(e) => setT(Number(e.target.value))}
          style={{ flex: 1 }}
        />
        <span className="time-badge">t = {fmtT(current)} ч</span>
      </div>

      <ResponsiveContainer width="100%" height={560}>
        <RechartsRadarChart data={data} outerRadius="72%">
          <PolarGrid stroke="#e2e8f0" />
          <PolarAngleAxis dataKey="label" tick={{ fontSize: 17 }} />
          <PolarRadiusAxis
            domain={[0, 100]} angle={90}
            tickFormatter={(v) => `${v}%`}
            tick={{ fontSize: 9 }}
          />
          <Tooltip formatter={(v, name) => [`${Number(v).toFixed(1)}%`, name]} />
          <Legend />
          <Radar
            name={`K(t), t = ${fmtT(current)} ч`}
            dataKey="cur"
            stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.35} strokeWidth={2}
          />
          <Radar
            name="Предельные значения"
            dataKey="cond"
            stroke="#dc2626" strokeWidth={2} fill="none"
            dot={{ r: 3, fill: '#dc2626' }}
          />
        </RechartsRadarChart>
      </ResponsiveContainer>

      {/* Мини-радары: 6 снимков состояния во времени, 3 сверху / 3 снизу */}
      <div className="panel-header" style={{ marginTop: 16 }}>
        <h3>Динамика по времени</h3>
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: 12,
          marginTop: 8,
        }}
      >
        {snapshots.map(({ normTime, realTime, state }) => {
          const snapData = STATE_NAMES.map((label, i) => {
            const key = `K${i + 1}`
            const cond = conditions[key] ?? 0.5
            return {
              key,
              label: formatK(key),
              cur: clamp(state[key] * 100, 0, 100),
              cond: clamp(cond * 100, 0, 100),
            }
          })
          return (
            <div key={normTime} style={{ minWidth: 0 }}>
              <div style={{ textAlign: 'center', fontSize: 14, marginBottom: 2 }}>
                <b>t = {normTime.toFixed(1)}</b>
              </div>
              <ResponsiveContainer width="100%" height={320}>
                <RechartsRadarChart data={snapData} outerRadius="75%">
                  <PolarGrid stroke="#e2e8f0" />
                  <PolarAngleAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                  <Tooltip formatter={(v) => [`${Number(v).toFixed(1)}%`]} />
                  <Radar
                    dataKey="cur"
                    stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.35} strokeWidth={2}
                    isAnimationActive={false}
                  />
                  <Radar
                    dataKey="cond"
                    stroke="#dc2626" strokeWidth={1.5} fill="none"
                    dot={{ r: 2, fill: '#dc2626' }}
                    isAnimationActive={false}
                  />
                </RechartsRadarChart>
              </ResponsiveContainer>
            </div>
          )
        })}
      </div>
    </div>
  )
}