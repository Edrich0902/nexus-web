<script setup lang="ts">
import { computed, type Component } from 'vue'

const props = defineProps<{
  category: string
  tier: 'bronze' | 'silver' | 'gold' | 'platinum'
  unlocked: boolean
  icon: Component
  size?: number
}>()

const uid = Math.random().toString(36).slice(2, 9)

const GRADIENT_STOPS: Record<string, [string, string, string]> = {
  bronze: ['#f2bd88', '#b86827', '#63310d'],
  silver: ['#f8fafc', '#94a3b8', '#475569'],
  gold: ['#fef08a', '#eab308', '#854d0e'],
  platinum: ['#a7f3d0', '#14b8a6', '#065f46'],
}

const ICON_COLOR: Record<string, string> = {
  bronze: '#f8d2a6',
  silver: '#f1f5f9',
  gold: '#fef08a',
  platinum: '#6ee7b7',
}

const stops = computed(() =>
  props.unlocked ? (GRADIENT_STOPS[props.tier] ?? GRADIENT_STOPS.bronze) : ['#2d3635', '#1d2423', '#121716'],
)

const iconColor = computed(() => (props.unlocked ? (ICON_COLOR[props.tier] ?? '#fff') : '#5b6664'))
const px = computed(() => props.size ?? 48)

const shapePath = computed(() => {
  switch (props.category) {
    case 'Volume': // Hexagon
      return 'M24 3 L42 13.5 L42 34.5 L24 45 L6 34.5 L6 13.5 Z'
    case 'Collections': // Shield
      return 'M24 3 L41 9 L41 25 C41 35 33 41 24 45 C15 41 7 35 7 25 L7 9 Z'
    case 'Darkroom': // Cut diamond
      return 'M14 4 L34 4 L44 16 L24 45 L4 16 Z'
    case 'AI Coach': // Rosette seal
      return 'M24 2 L28.8 7.6 L36.1 6.1 L37.7 13.4 L44.5 17.5 L42 24.5 L44.5 31.5 L37.7 35.6 L36.1 42.9 L28.8 41.4 L24 46 L19.2 41.4 L11.9 42.9 L10.3 35.6 L3.5 31.5 L6 24.5 L3.5 17.5 L10.3 13.4 L11.9 6.1 L19.2 7.6 Z'
    case 'Score': // Octagon medal
      return 'M16 3 L32 3 L45 16 L45 32 L32 45 L16 45 L3 32 L3 16 Z'
    case 'Craft': // Rounded badge circle-hex
      return 'M24 3 C36 3 45 12 45 24 C45 36 36 45 24 45 C12 45 3 36 3 24 C3 12 12 3 24 3 Z'
    default: // Challenges — Pennant crest
      return 'M8 4 L40 4 L43 12 L40 31 L24 45 L8 31 L5 12 Z'
  }
})

const innerPath = computed(() => {
  switch (props.category) {
    case 'Volume':
      return 'M24 7 L38.5 15.5 L38.5 32.5 L24 41 L9.5 32.5 L9.5 15.5 Z'
    case 'Collections':
      return 'M24 7 L37 11.8 L37 24.5 C37 32.5 30.8 37.5 24 41 C17.2 37.5 11 32.5 11 24.5 L11 11.8 Z'
    case 'Darkroom':
      return 'M16 8 L32 8 L39.5 17 L24 40 L8.5 17 Z'
    case 'Score':
      return 'M17.5 7 L30.5 7 L41 17.5 L41 30.5 L30.5 41 L17.5 41 L7 30.5 L7 17.5 Z'
    case 'Craft':
      return 'M24 7.5 C33.1 7.5 40.5 14.9 40.5 24 C40.5 33.1 33.1 40.5 24 40.5 C14.9 40.5 7.5 33.1 7.5 24 C7.5 14.9 14.9 7.5 24 7.5 Z'
    case 'Challenges':
      return 'M11.5 8 L36.5 8 L39 13.5 L36.5 29 L24 40 L11.5 29 L9 13.5 Z'
    default:
      return 'M24 8.5 C32.6 8.5 39.5 15.4 39.5 24 C39.5 32.6 32.6 39.5 24 39.5 C15.4 39.5 8.5 32.6 8.5 24 C8.5 15.4 15.4 8.5 24 8.5 Z'
  }
})
</script>

<template>
  <div
    class="emblem"
    :class="[tier, { unlocked }]"
    :style="{ width: `${px}px`, height: `${px}px` }"
    :title="`${category} · ${tier}`"
  >
    <svg viewBox="0 0 48 48" :width="px" :height="px" aria-hidden="true">
      <defs>
        <linearGradient :id="`rim-${uid}`" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" :stop-color="stops[0]" />
          <stop offset="48%" :stop-color="stops[1]" />
          <stop offset="100%" :stop-color="stops[2]" />
        </linearGradient>
        <linearGradient :id="`plate-${uid}`" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" :stop-color="unlocked ? '#1a2321' : '#141918'" />
          <stop offset="100%" :stop-color="unlocked ? '#090e0d' : '#0b0e0e'" />
        </linearGradient>
        <linearGradient :id="`sheen-${uid}`" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#ffffff" :stop-opacity="unlocked ? 0.28 : 0.05" />
          <stop offset="45%" stop-color="#ffffff" stop-opacity="0" />
        </linearGradient>
      </defs>
      <path :d="shapePath" :fill="`url(#rim-${uid})`" />
      <path :d="innerPath" :fill="`url(#plate-${uid})`" />
      <path :d="innerPath" :fill="`url(#sheen-${uid})`" />
    </svg>
    <component :is="icon" class="emblem-icon" :size="Math.round(px * 0.37)" :stroke-width="2" :style="{ color: iconColor }" />
  </div>
</template>

<style scoped>
.emblem {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.emblem.unlocked.platinum { filter: drop-shadow(0 0 8px rgba(20, 184, 166, 0.45)); }
.emblem.unlocked.gold { filter: drop-shadow(0 0 6px rgba(250, 204, 21, 0.3)); }
.emblem-icon { position: absolute; pointer-events: none; }
</style>
