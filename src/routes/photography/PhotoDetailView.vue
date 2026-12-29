<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  DEFAULT_EDIT_PARAMS,
  analyzePhoto,
  buildCssFilter,
  createPhotoCollection,
  createPhotoPreset,
  deletePhoto,
  deletePhotoPreset,
  fetchPhoto,
  fetchPhotoCollections,
  fetchPhotoPresets,
  updatePhoto,
  uploadPhoto,
  type PhotoCollection,
  type PhotoEditParams,
  type PhotoPreset,
  type PhotoRecord,
} from '@services/photography/photography.service'

const route = useRoute()
const router = useRouter()

const photo = ref<PhotoRecord | null>(null)
const collections = ref<PhotoCollection[]>([])
const presets = ref<PhotoPreset[]>([])
const loading = ref(true)
const error = ref<string | null>(null)

const mode = ref<'coach' | 'darkroom' | 'info'>('coach')
const splitMode = ref(false)
const splitPos = ref(50)
const histCanvas = ref<HTMLCanvasElement | null>(null)
const clipShadows = ref(false)
const clipHighlights = ref(false)
const showSavePreset = ref(false)
const showHistGuide = ref(false)
const newPresetName = ref('')
const selectedPreset = ref<PhotoPreset | null>(null)
const pendingDeletePreset = ref<PhotoPreset | null>(null)
let sourceThumbImg: HTMLImageElement | null = null
let histRaf = 0
const analyzing = ref(false)
const saving = ref(false)
const metaSaving = ref(false)
const colSaving = ref(false)
const downloading = ref(false)
const deleting = ref(false)
const showBefore = ref(false)
const showDeleteModal = ref(false)
const showNewCol = ref(false)
const showFullscreen = ref(false)
const gridMode = ref<'off' | 'thirds' | 'golden' | 'diag' | 'cross'>('off')
const GRID_ORDER: Array<'off' | 'thirds' | 'golden' | 'diag' | 'cross'> = ['off', 'thirds', 'golden', 'diag', 'cross']
const GRID_LABELS: Record<string, string> = { off: 'GRID', thirds: '3×3', golden: 'PHI', diag: 'DIAG', cross: 'CROSS' }
function cycleGrid(): void {
  const idx = GRID_ORDER.indexOf(gridMode.value)
  gridMode.value = GRID_ORDER[(idx + 1) % GRID_ORDER.length]
}

const retryInputRef = ref<HTMLInputElement | null>(null)
const uploadingRetry = ref(false)
async function onRetrySelected(ev: Event): Promise<void> {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !photo.value || uploadingRetry.value) return
  uploadingRetry.value = true
  error.value = null
  try {
    const fd = new FormData()
    fd.append('file', file)
    fd.append('parent_photo_id', String(photo.value.id))
    fd.append('title', `${photo.value.title || 'Shot'} (Retry)`)
    const created = await uploadPhoto(fd)
    void router.push(`/photography/${created.id}`)
  } catch {
    error.value = 'Could not upload retry photo.'
  } finally {
    uploadingRetry.value = false
  }
}

const skillRows = computed(() => {
  const s = photo.value?.ai_feedback?.skill_scores
  if (!s) return []
  return [
    { key: 'composition', label: 'Composition', val: s.composition },
    { key: 'lighting', label: 'Lighting', val: s.lighting },
    { key: 'color', label: 'Color', val: s.color },
    { key: 'exposure', label: 'Exposure', val: s.exposure },
    { key: 'focus', label: 'Focus', val: s.focus },
  ].filter((r) => typeof r.val === 'number')
})
const zoom = ref(1)
const panX = ref(0)
const panY = ref(0)
const smoothZoom = ref(false)
let panStartX = 0
let panStartY = 0
let panOriginX = 0
let panOriginY = 0
let isPanning = false
let dragged = false

function openFullscreen(): void {
  zoom.value = 1
  panX.value = 0
  panY.value = 0
  smoothZoom.value = false
  showFullscreen.value = true
}

function closeFullscreen(): void {
  showFullscreen.value = false
  zoom.value = 1
  panX.value = 0
  panY.value = 0
  smoothZoom.value = false
}

function setZoom(next: number, animate = true): void {
  smoothZoom.value = animate
  const clamped = Math.max(1, Math.min(4, Number(next.toFixed(3))))
  if (clamped === 1) {
    panX.value = 0
    panY.value = 0
  } else if (zoom.value > 0) {
    const ratio = clamped / zoom.value
    panX.value = panX.value * ratio
    panY.value = panY.value * ratio
  }
  zoom.value = clamped
}

function zoomAtPoint(nextZoom: number, clientX: number, clientY: number, el: HTMLElement | null, animate = true): void {
  smoothZoom.value = animate
  const clamped = Math.max(1, Math.min(4, Number(nextZoom.toFixed(3))))
  if (clamped === 1 || !el) {
    zoom.value = clamped
    panX.value = 0
    panY.value = 0
    return
  }
  const rect = el.getBoundingClientRect()
  const cx = rect.left + rect.width / 2
  const cy = rect.top + rect.height / 2
  const ox = clientX - cx - panX.value
  const oy = clientY - cy - panY.value
  const ratio = clamped / zoom.value
  panX.value = panX.value - ox * (ratio - 1)
  panY.value = panY.value - oy * (ratio - 1)
  zoom.value = clamped
}

function onWheelZoom(ev: WheelEvent): void {
  // Exponential curve gives silky trackpad pinch (ctrlKey) and mouse wheel scaling.
  const sensitivity = ev.ctrlKey ? 0.009 : 0.0022
  const next = zoom.value * Math.exp(-ev.deltaY * sensitivity)
  zoomAtPoint(next, ev.clientX, ev.clientY, ev.currentTarget as HTMLElement, false)
}

function onPanStart(ev: PointerEvent): void {
  dragged = false
  if (zoom.value <= 1) return
  isPanning = true
  smoothZoom.value = false
  panStartX = ev.clientX
  panStartY = ev.clientY
  panOriginX = panX.value
  panOriginY = panY.value
  ;(ev.currentTarget as HTMLElement)?.setPointerCapture?.(ev.pointerId)
}

let panRaf = 0
let nextPanX = 0
let nextPanY = 0

function onPanMove(ev: PointerEvent): void {
  if (!isPanning) return
  const dx = ev.clientX - panStartX
  const dy = ev.clientY - panStartY
  if (Math.hypot(dx, dy) > 4) dragged = true
  nextPanX = panOriginX + dx
  nextPanY = panOriginY + dy
  if (!panRaf) {
    panRaf = requestAnimationFrame(() => {
      panX.value = nextPanX
      panY.value = nextPanY
      panRaf = 0
    })
  }
}

function onPanEnd(): void {
  isPanning = false
}

function onStageClick(ev: MouseEvent): void {
  if (dragged) return
  const target = zoom.value > 1.05 ? 1 : 1.75
  zoomAtPoint(target, ev.clientX, ev.clientY, ev.currentTarget as HTMLElement, true)
}

const coachNotes = ref('')
const newColName = ref('')
const editTitle = ref('')
const editCaption = ref('')

const edits = reactive<PhotoEditParams>({ ...DEFAULT_EDIT_PARAMS })

const filterStyle = computed(() => (showBefore.value ? 'none' : buildCssFilter(edits)))
const vignetteOpacity = computed(() => (showBefore.value ? 0 : Math.min(0.75, (edits.vignette ?? 0) / 70)))

const aspectStyle = computed(() => {
  if (!edits.aspect || edits.aspect === 'original') return {}
  const map: Record<string, string> = { '4:5': '4 / 5', '1:1': '1 / 1', '16:9': '16 / 9', '3:2': '3 / 2' }
  return { aspectRatio: map[edits.aspect], objectFit: 'cover' as const }
})

const filmstrip = computed(() => {
  const p = photo.value
  if (!p) return []
  return [
    p.focal_length,
    p.aperture,
    p.shutter_speed,
    p.iso ? `ISO ${p.iso}` : null,
    p.camera_model,
  ].filter(Boolean) as string[]
})

const exifItems = computed(() => {
  const p = photo.value
  if (!p) return []
  return [
    { label: 'CAMERA', value: [p.camera_make, p.camera_model].filter(Boolean).join(' ') || '—' },
    { label: 'LENS', value: p.lens || '—' },
    { label: 'FOCAL LENGTH', value: p.focal_length || '—' },
    { label: 'APERTURE', value: p.aperture || '—' },
    { label: 'SHUTTER SPEED', value: p.shutter_speed || '—' },
    { label: 'ISO', value: p.iso ? `ISO ${p.iso}` : '—' },
    { label: 'RESOLUTION', value: p.width && p.height ? `${p.width} × ${p.height}` : '—' },
  ]
})

const dials = computed(() => {
  const r = photo.value?.ai_feedback?.recommended_settings
  if (!r) return []
  const p = photo.value
  return [
    { key: 'APERTURE', target: r.aperture, now: p?.aperture },
    { key: 'SHUTTER', target: r.shutter_speed, now: p?.shutter_speed },
    { key: 'ISO', target: r.iso, now: p?.iso ? `ISO ${p.iso}` : null },
    { key: 'FOCAL', target: r.focal_length, now: p?.focal_length },
    { key: 'MODE', target: r.mode, now: null },
    { key: 'WHITE BAL.', target: r.white_balance, now: null },
    { key: 'METERING', target: r.metering, now: null },
  ].filter((d) => d.target && d.target.trim() !== '')
})

const assignedIds = computed(() => new Set((photo.value?.collections ?? []).map((c) => c.id)))
const hasUnsavedEdits = computed(() => {
  const saved = { ...DEFAULT_EDIT_PARAMS, ...(photo.value?.edit_params ?? {}) }
  return (Object.keys(DEFAULT_EDIT_PARAMS) as Array<keyof PhotoEditParams>).some((k) => edits[k] !== saved[k])
})

const scorePercent = computed(() => {
  const s = photo.value?.ai_feedback?.score ?? 0
  return Math.max(0, Math.min(100, s * 10))
})

function syncFrom(p: PhotoRecord): void {
  Object.assign(edits, DEFAULT_EDIT_PARAMS, p.edit_params ?? {})
  editTitle.value = p.title || ''
  editCaption.value = p.caption || ''
}

async function load(): Promise<void> {
  loading.value = true
  error.value = null
  try {
    const id = Number(route.params.id)
    const [data, cols, presetList] = await Promise.all([
      fetchPhoto(id),
      fetchPhotoCollections(),
      fetchPhotoPresets().catch(() => [] as PhotoPreset[]),
    ])
    photo.value = data
    collections.value = cols
    presets.value = presetList
    syncFrom(data)
    void initHistogramSource(data.thumb_url || data.url)
  } catch {
    error.value = 'Photo not found.'
  } finally {
    loading.value = false
  }
}

async function saveEdits(): Promise<void> {
  if (!photo.value || saving.value) return
  saving.value = true
  error.value = null
  try {
    photo.value = await updatePhoto(photo.value.id, { edit_params: { ...edits } })
  } catch {
    error.value = 'Could not save edits. Please try again.'
  } finally {
    saving.value = false
  }
}

async function saveMeta(): Promise<void> {
  if (!photo.value || metaSaving.value) return
  metaSaving.value = true
  error.value = null
  try {
    photo.value = await updatePhoto(photo.value.id, {
      title: editTitle.value.trim() || null,
      caption: editCaption.value.trim() || null,
    })
  } catch {
    error.value = 'Could not save details.'
  } finally {
    metaSaving.value = false
  }
}

function resetEdits(): void {
  Object.assign(edits, DEFAULT_EDIT_PARAMS)
}

function zeroSlider(key: keyof Omit<PhotoEditParams, 'aspect'>): void {
  edits[key] = 0
}

function applyPreset(preset: PhotoPreset): void {
  selectedPreset.value = preset
  Object.assign(edits, DEFAULT_EDIT_PARAMS, preset.params ?? {})
  scheduleHistogram()
}

async function savePreset(): Promise<void> {
  const name = newPresetName.value.trim()
  if (!name) return
  try {
    const created = await createPhotoPreset(name, { ...edits })
    presets.value = [...presets.value, created].sort((a, b) => a.name.localeCompare(b.name))
    selectedPreset.value = created
    newPresetName.value = ''
    showSavePreset.value = false
  } catch {
    error.value = 'Could not save preset.'
  }
}

async function confirmDeletePreset(): Promise<void> {
  const target = pendingDeletePreset.value
  if (!target) return
  try {
    await deletePhotoPreset(target.id)
    presets.value = presets.value.filter((p) => p.id !== target.id)
    if (selectedPreset.value?.id === target.id) selectedPreset.value = null
  } catch {
    error.value = 'Could not remove preset.'
  } finally {
    pendingDeletePreset.value = null
  }
}

async function initHistogramSource(url: string): Promise<void> {
  try {
    const resp = await fetch(url, { mode: 'cors' })
    if (!resp.ok) return
    const blob = await resp.blob()
    const objUrl = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => {
      sourceThumbImg = img
      URL.revokeObjectURL(objUrl)
      scheduleHistogram()
    }
    img.onerror = () => URL.revokeObjectURL(objUrl)
    img.src = objUrl
  } catch {
    // Non-critical preview feature.
  }
}

function scheduleHistogram(): void {
  if (histRaf) return
  histRaf = requestAnimationFrame(() => {
    histRaf = 0
    drawHistogram()
  })
}

function drawHistogram(): void {
  const canvas = histCanvas.value
  const img = sourceThumbImg
  if (!canvas || !img) return
  const sampleW = 160
  const sampleH = Math.max(40, Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * sampleW))
  const off = document.createElement('canvas')
  off.width = sampleW
  off.height = sampleH
  const octx = off.getContext('2d')
  if (!octx) return
  octx.filter = buildCssFilter(edits)
  octx.drawImage(img, 0, 0, sampleW, sampleH)
  const data = octx.getImageData(0, 0, sampleW, sampleH).data

  const rBins = new Uint32Array(64)
  const gBins = new Uint32Array(64)
  const bBins = new Uint32Array(64)
  const lBins = new Uint32Array(64)
  let shadowClips = 0
  let hiClips = 0
  const totalPx = sampleW * sampleH

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] ?? 0
    const g = data[i + 1] ?? 0
    const b = data[i + 2] ?? 0
    const l = Math.min(255, Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b))
    rBins[r >> 2] = (rBins[r >> 2] ?? 0) + 1
    gBins[g >> 2] = (gBins[g >> 2] ?? 0) + 1
    bBins[b >> 2] = (bBins[b >> 2] ?? 0) + 1
    lBins[l >> 2] = (lBins[l >> 2] ?? 0) + 1
    if (l <= 3) shadowClips++
    if (l >= 252) hiClips++
  }

  clipShadows.value = shadowClips / totalPx > 0.02
  clipHighlights.value = hiClips / totalPx > 0.02

  const w = canvas.width
  const h = canvas.height
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, w, h)

  let maxVal = 1
  for (let i = 0; i < 64; i++) {
    maxVal = Math.max(maxVal, rBins[i] ?? 0, gBins[i] ?? 0, bBins[i] ?? 0, lBins[i] ?? 0)
  }

  const drawCurve = (bins: Uint32Array, stroke: string, fill: string) => {
    ctx.beginPath()
    ctx.moveTo(0, h)
    for (let i = 0; i < 64; i++) {
      const x = (i / 63) * w
      const y = h - ((bins[i] ?? 0) / maxVal) * (h - 4)
      ctx.lineTo(x, y)
    }
    ctx.lineTo(w, h)
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()
    ctx.strokeStyle = stroke
    ctx.lineWidth = 1.1
    ctx.stroke()
  }

  drawCurve(rBins, 'rgba(239,68,68,0.8)', 'rgba(239,68,68,0.14)')
  drawCurve(gBins, 'rgba(52,211,153,0.8)', 'rgba(52,211,153,0.14)')
  drawCurve(bBins, 'rgba(96,165,250,0.8)', 'rgba(96,165,250,0.14)')
  drawCurve(lBins, 'rgba(255,255,255,0.7)', 'rgba(255,255,255,0.1)')
}

function onSplitDrag(ev: PointerEvent): void {
  const host = ev.currentTarget as HTMLElement | null
  if (!host) return
  const update = (e: PointerEvent) => {
    const rect = host.getBoundingClientRect()
    splitPos.value = Math.max(4, Math.min(96, ((e.clientX - rect.left) / rect.width) * 100))
  }
  update(ev)
  host.setPointerCapture?.(ev.pointerId)
  const onMove = (e: PointerEvent) => update(e)
  const onUp = () => {
    host.removeEventListener('pointermove', onMove)
    host.removeEventListener('pointerup', onUp)
    host.removeEventListener('pointercancel', onUp)
  }
  host.addEventListener('pointermove', onMove)
  host.addEventListener('pointerup', onUp)
  host.addEventListener('pointercancel', onUp)
}

function applyAiEdits(): void {
  const s = photo.value?.ai_feedback?.suggested_edits
  if (!s) return
  Object.assign(edits, {
    exposure: clamp(s.exposure ?? 0, -50, 50),
    contrast: clamp(s.contrast ?? 0, -50, 50),
    highlights: clamp(s.highlights ?? 0, -50, 50),
    shadows: clamp(s.shadows ?? 0, -50, 50),
    saturation: clamp(s.saturation ?? 0, -50, 50),
    temperature: clamp(s.temperature ?? 0, -50, 50),
    vignette: clamp(s.vignette ?? 0, 0, 50),
  })
  mode.value = 'darkroom'
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

async function runAnalysis(): Promise<void> {
  if (!photo.value || analyzing.value) return
  analyzing.value = true
  error.value = null
  try {
    photo.value = await analyzePhoto(photo.value.id, coachNotes.value.trim() || undefined)
  } catch {
    error.value = 'AI analysis failed. Please try again.'
  } finally {
    analyzing.value = false
  }
}

async function toggleCollection(colId: number): Promise<void> {
  if (!photo.value || colSaving.value) return
  colSaving.value = true
  error.value = null
  const next = new Set(assignedIds.value)
  if (next.has(colId)) next.delete(colId)
  else next.add(colId)
  try {
    photo.value = await updatePhoto(photo.value.id, { collection_ids: Array.from(next) })
  } catch {
    error.value = 'Could not update collections.'
  } finally {
    colSaving.value = false
  }
}

async function addCollection(): Promise<void> {
  const name = newColName.value.trim()
  if (!name || !photo.value) return
  try {
    const created = await createPhotoCollection(name)
    collections.value = [...collections.value, created].sort((a, b) => a.name.localeCompare(b.name))
    newColName.value = ''
    showNewCol.value = false
    await toggleCollection(created.id)
  } catch {
    error.value = 'Could not create collection.'
  }
}

async function toggleFeatured(): Promise<void> {
  if (!photo.value) return
  error.value = null
  try {
    photo.value = await updatePhoto(photo.value.id, { is_featured: !photo.value.is_featured })
  } catch {
    error.value = 'Could not update featured status.'
  }
}

async function confirmDelete(): Promise<void> {
  if (!photo.value || deleting.value) return
  deleting.value = true
  error.value = null
  try {
    await deletePhoto(photo.value.id)
    showDeleteModal.value = false
    void router.push('/photography')
  } catch {
    error.value = 'Could not delete photo. Please try again.'
    showDeleteModal.value = false
  } finally {
    deleting.value = false
  }
}

async function downloadEdited(): Promise<void> {
  if (!photo.value || downloading.value) return
  downloading.value = true
  error.value = null
  let objectUrl: string | null = null
  try {
    const resp = await fetch(photo.value.url, { mode: 'cors' })
    if (!resp.ok) throw new Error('fetch')
    const srcBlob = await resp.blob()
    objectUrl = URL.createObjectURL(srcBlob)

    const img = new Image()
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('load'))
      img.src = objectUrl!
    })

    const srcW = img.naturalWidth
    const srcH = img.naturalHeight
    let sx = 0, sy = 0, sw = srcW, sh = srcH

    const targetRatioMap: Record<string, number> = { '4:5': 4 / 5, '1:1': 1, '16:9': 16 / 9, '3:2': 3 / 2 }
    const targetRatio = edits.aspect && edits.aspect !== 'original' ? targetRatioMap[edits.aspect] : null
    if (targetRatio) {
      const current = srcW / srcH
      if (current > targetRatio) {
        sw = Math.round(srcH * targetRatio)
        sx = Math.round((srcW - sw) / 2)
      } else {
        sh = Math.round(srcW / targetRatio)
        sy = Math.round((srcH - sh) / 2)
      }
    }

    const canvas = document.createElement('canvas')
    canvas.width = sw
    canvas.height = sh
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas')

    ctx.filter = buildCssFilter(edits)
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh)
    ctx.filter = 'none'

    if (edits.vignette > 0) {
      const cx = sw / 2
      const cy = sh / 2
      const radius = Math.hypot(cx, cy)
      const grad = ctx.createRadialGradient(cx, cy, radius * 0.35, cx, cy, radius)
      grad.addColorStop(0, 'rgba(0,0,0,0)')
      grad.addColorStop(1, `rgba(0,0,0,${Math.min(0.75, edits.vignette / 70)})`)
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, sw, sh)
    }

    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.95))
    if (!blob) throw new Error('blob')

    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${(photo.value.title || 'nexus-photo').replace(/[^a-z0-9-_]+/gi, '_')}-edited.jpg`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1500)
  } catch {
    error.value = 'Could not export edited image.'
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl)
    downloading.value = false
  }
}

const SLIDERS: Array<{ key: keyof Omit<PhotoEditParams, 'aspect'>; label: string; min: number; max: number }> = [
  { key: 'exposure', label: 'Exposure', min: -50, max: 50 },
  { key: 'contrast', label: 'Contrast', min: -50, max: 50 },
  { key: 'highlights', label: 'Highlights', min: -50, max: 50 },
  { key: 'shadows', label: 'Shadows', min: -50, max: 50 },
  { key: 'saturation', label: 'Saturation', min: -50, max: 50 },
  { key: 'temperature', label: 'Temperature', min: -50, max: 50 },
  { key: 'vignette', label: 'Vignette', min: 0, max: 50 },
]

watch(mode, (m) => {
  if (m === 'darkroom') void nextTick(() => scheduleHistogram())
})

watch(edits, () => {
  if (mode.value === 'darkroom') scheduleHistogram()
}, { deep: true })

onMounted(() => void load())
</script>

<template>
  <div class="darkroom">
    <div v-if="photo" class="ambient-glow" :style="{ backgroundImage: `url(${photo.url})` }" aria-hidden="true" />

    <div v-if="loading" class="loading-box">Opening darkroom…</div>
    <div v-else-if="!photo" class="loading-box">{{ error || 'Photo not found.' }}</div>

    <div v-else class="studio-shell">
      <section class="print-stage">
        <header class="stage-top">
          <RouterLink to="/photography" class="back-pill">← Gallery</RouterLink>
          <span class="stage-title">{{ photo.title || 'Untitled' }}</span>
          <div class="stage-actions">
            <button type="button" class="icon-pill" title="Fullscreen & zoom" @click="openFullscreen">
              ⛶
            </button>
            <button type="button" class="icon-pill" :class="{ active: photo.is_featured }" :title="photo.is_featured ? 'Unfeature' : 'Feature'" @click="toggleFeatured">
              {{ photo.is_featured ? '★' : '☆' }}
            </button>
            <button type="button" class="icon-pill" :disabled="downloading" title="Download full-res edited JPEG" @click="downloadEdited">
              {{ downloading ? '…' : '↓' }}
            </button>
            <button type="button" class="icon-pill danger" title="Delete photo" @click="showDeleteModal = true">
              ✕
            </button>
          </div>
        </header>

        <div class="print-frame">
          <div class="print-mat">
            <img
              :src="photo.url"
              :alt="photo.title || ''"
              crossorigin="anonymous"
              class="print-img zoomable"
              :style="{ filter: filterStyle, ...aspectStyle }"
              @dblclick="openFullscreen"
            />
            <img
              v-if="splitMode"
              :src="photo.url"
              alt=""
              crossorigin="anonymous"
              class="print-img split-orig"
              :style="{ ...aspectStyle, clipPath: `inset(0 ${100 - splitPos}% 0 0)` }"
            />
            <div v-if="splitMode" class="split-hit" @pointerdown="onSplitDrag">
              <div class="split-line" :style="{ left: `${splitPos}%` }">
                <span class="split-knob">‹ ›</span>
              </div>
            </div>
            <div class="vignette-layer" :style="{ opacity: vignetteOpacity }" />
            <svg v-if="gridMode !== 'off'" class="grid-overlay" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <template v-if="gridMode === 'thirds'">
                <line x1="33.33" y1="0" x2="33.33" y2="100" />
                <line x1="66.66" y1="0" x2="66.66" y2="100" />
                <line x1="0" y1="33.33" x2="100" y2="33.33" />
                <line x1="0" y1="66.66" x2="100" y2="66.66" />
              </template>
              <template v-else-if="gridMode === 'golden'">
                <line x1="38.2" y1="0" x2="38.2" y2="100" />
                <line x1="61.8" y1="0" x2="61.8" y2="100" />
                <line x1="0" y1="38.2" x2="100" y2="38.2" />
                <line x1="0" y1="61.8" x2="100" y2="61.8" />
              </template>
              <template v-else-if="gridMode === 'diag'">
                <line x1="0" y1="0" x2="100" y2="100" />
                <line x1="100" y1="0" x2="0" y2="100" />
              </template>
              <template v-else-if="gridMode === 'cross'">
                <line x1="50" y1="0" x2="50" y2="100" />
                <line x1="0" y1="50" x2="100" y2="50" />
              </template>
            </svg>
            <div class="stage-fab-row">
              <button type="button" class="compare-fab" :class="{ active: gridMode !== 'off' }" @click="cycleGrid">
                {{ GRID_LABELS[gridMode] }}
              </button>
              <button type="button" class="compare-fab" :class="{ active: splitMode }" @click="splitMode = !splitMode">
                {{ splitMode ? 'SPLIT ON' : 'SPLIT' }}
              </button>
              <button
                type="button"
                class="compare-fab"
                @pointerdown="showBefore = true"
                @pointerup="showBefore = false"
                @pointerleave="showBefore = false"
                @pointercancel="showBefore = false"
                @contextmenu.prevent
              >
                {{ showBefore ? 'ORIGINAL' : 'HOLD BEFORE' }}
              </button>
            </div>
          </div>
        </div>

        <footer class="filmstrip">
          <template v-if="filmstrip.length">
            <span v-for="(item, idx) in filmstrip" :key="idx" class="fs-item mono">{{ item }}</span>
          </template>
          <span v-else class="fs-item mono muted">{{ photo.width && photo.height ? `${photo.width} × ${photo.height} · No camera EXIF` : 'No camera EXIF recorded' }}</span>
        </footer>
      </section>

      <aside class="studio-rail">
        <nav class="mode-tabs" role="tablist" aria-label="Photo studio modes">
          <button type="button" role="tab" :aria-selected="mode === 'coach'" :class="{ active: mode === 'coach' }" @click="mode = 'coach'">Coach</button>
          <button type="button" role="tab" :aria-selected="mode === 'darkroom'" :class="{ active: mode === 'darkroom' }" @click="mode = 'darkroom'">
            Darkroom<span v-if="hasUnsavedEdits" class="dot" />
          </button>
          <button type="button" role="tab" :aria-selected="mode === 'info'" :class="{ active: mode === 'info' }" @click="mode = 'info'">Info</button>
        </nav>

        <div v-if="error" class="err-banner">{{ error }}</div>

        <div class="rail-scroll">
          <div v-if="mode === 'coach'" class="rail-pane">
            <div v-if="photo.ai_feedback" class="score-hero">
              <div class="score-ring" :style="{ '--pct': `${scorePercent}%` }">
                <div class="score-inner">
                  <strong>{{ photo.ai_feedback.score }}</strong>
                  <small>/10</small>
                </div>
              </div>
              <p class="score-summary">{{ photo.ai_feedback.summary }}</p>
            </div>

            <div class="coach-prompt">
              <textarea v-model="coachNotes" rows="2" placeholder="Optional intent (e.g. handheld at dusk, wanted sharper eyes)" />
              <button type="button" class="btn-accent full" :disabled="analyzing" @click="runAnalysis">
                {{ analyzing ? 'Analyzing with Gemini…' : (photo.ai_feedback ? 'Re-analyze shot' : 'Analyze with Gemini') }}
              </button>
            </div>

            <template v-if="photo.ai_feedback">
              <button v-if="photo.ai_feedback.suggested_edits" type="button" class="btn-outline full" @click="applyAiEdits">
                ✦ Apply AI suggested edits →
              </button>

              <div v-if="skillRows.length" class="skill-mini">
                <span class="eyebrow">SKILL SCORES</span>
                <div v-for="sr in skillRows" :key="sr.key" class="sm-row">
                  <div class="sm-meta"><span>{{ sr.label }}</span><strong class="mono">{{ sr.val }}/10</strong></div>
                  <div class="sm-track"><div class="sm-fill" :style="{ width: `${((sr.val ?? 0) / 10) * 100}%` }" /></div>
                </div>
              </div>

              <div v-if="photo.ai_feedback.reshoot_drill" class="drill-section">
                <span class="eyebrow">RE-SHOOT DRILL</span>
                <strong class="drill-title">{{ photo.ai_feedback.reshoot_drill.title }}</strong>
                <p class="drill-copy">{{ photo.ai_feedback.reshoot_drill.instructions }}</p>
                <div class="drill-meta mono">
                  <span>{{ photo.ai_feedback.reshoot_drill.target_setting }}</span>
                </div>
                <p class="drill-goal">Goal: {{ photo.ai_feedback.reshoot_drill.goal }}</p>
                <input ref="retryInputRef" type="file" accept="image/*" hidden @change="onRetrySelected" />
                <button type="button" class="btn-outline full" :disabled="uploadingRetry" @click="retryInputRef?.click()">
                  {{ uploadingRetry ? 'Uploading retry…' : '↑ Upload retry shot' }}
                </button>
              </div>

              <div v-if="photo.parent_photo || (photo.retries && photo.retries.length)" class="critique-block">
                <span class="eyebrow">{{ photo.parent_photo ? 'ORIGINAL SHOT' : 'RETRIES' }}</span>
                <RouterLink v-if="photo.parent_photo" :to="`/photography/${photo.parent_photo.id}`" class="retry-link">
                  <img :src="photo.parent_photo.thumb_url || photo.parent_photo.url" alt="" />
                  <div>
                    <strong>{{ photo.parent_photo.title || 'Original' }}</strong>
                    <span v-if="photo.parent_photo.ai_feedback?.score != null" class="mono">{{ photo.parent_photo.ai_feedback.score }}/10</span>
                  </div>
                </RouterLink>
                <RouterLink v-for="rt in (photo.retries ?? [])" :key="rt.id" :to="`/photography/${rt.id}`" class="retry-link">
                  <img :src="rt.thumb_url || rt.url" alt="" />
                  <div>
                    <strong>{{ rt.title || 'Retry' }}</strong>
                    <span v-if="rt.ai_feedback?.score != null" class="mono">{{ rt.ai_feedback.score }}/10</span>
                  </div>
                </RouterLink>
              </div>

              <div v-if="dials.length" class="dials-section">
                <span class="eyebrow">TARGET SETTINGS FOR THIS SHOT</span>
                <div class="dials-list">
                  <div v-for="d in dials" :key="d.key" class="dial-row">
                    <small>{{ d.key }}</small>
                    <div class="dial-val">
                      <span v-if="d.now" class="mono dial-now">{{ d.now }} →</span>
                      <strong class="mono">{{ d.target }}</strong>
                    </div>
                  </div>
                </div>
                <p v-if="photo.ai_feedback.recommended_settings?.why" class="dial-why">
                  {{ photo.ai_feedback.recommended_settings.why }}
                </p>
              </div>

              <div class="critique-block">
                <span class="eyebrow">STRENGTHS</span>
                <ul><li v-for="(s, i) in photo.ai_feedback.strengths" :key="i">{{ s }}</li></ul>
              </div>
              <div class="critique-block">
                <span class="eyebrow">NEXT IMPROVEMENTS</span>
                <ul><li v-for="(s, i) in photo.ai_feedback.improvements" :key="i">{{ s }}</li></ul>
              </div>
              <div class="critique-block"><span class="eyebrow">COMPOSITION</span><p>{{ photo.ai_feedback.composition }}</p></div>
              <div class="critique-block"><span class="eyebrow">LIGHTING</span><p>{{ photo.ai_feedback.lighting }}</p></div>
              <div class="critique-block"><span class="eyebrow">COLOR</span><p>{{ photo.ai_feedback.color }}</p></div>
              <div class="critique-block"><span class="eyebrow">SHOOTING NOTES</span><p>{{ photo.ai_feedback.settings_advice }}</p></div>
            </template>
          </div>

          <div v-else-if="mode === 'darkroom'" class="rail-pane">
            <!-- Live RGB + Luma Histogram -->
            <div class="hist-wrap">
              <div class="hist-head">
                <span class="eyebrow">
                  HISTOGRAM
                  <button type="button" class="hist-help" title="How to read a histogram" @click="showHistGuide = !showHistGuide">?</button>
                </span>
                <div class="clip-dots">
                  <span class="clip-dot" :class="{ on: clipShadows }" title="Shadow clipping">S</span>
                  <span class="clip-dot hi" :class="{ on: clipHighlights }" title="Highlight clipping">H</span>
                </div>
              </div>
              <canvas ref="histCanvas" width="320" height="72" class="hist-canvas" />
              <div v-if="showHistGuide" class="hist-guide">
                <p><strong>Left</strong> = dark shadows · <strong>Mid</strong> = normal tones · <strong>Right</strong> = bright highlights.</p>
                <p><strong>Lines:</strong> <span style="color:#fff">White</span> = overall brightness · <span style="color:#f87171">Red</span> = warm/skin · <span style="color:#34d399">Green</span> = foliage/mids · <span style="color:#60a5fa">Blue</span> = sky/cool.</p>
                <p><strong>S</strong> (blue): crushed blacks — lift Shadows/Exposure. <strong>H</strong> (red): blown whites — lower Highlights/Exposure.</p>
              </div>
            </div>

            <!-- Saved Edit Presets -->
            <div class="preset-section">
              <div class="dr-head">
                <span class="eyebrow">PRESETS</span>
                <button type="button" class="text-btn" @click="showSavePreset = !showSavePreset">+ Save look</button>
              </div>
              <form v-if="showSavePreset" class="new-col-row" @submit.prevent="savePreset">
                <input v-model="newPresetName" type="text" placeholder="Preset name (e.g. Moody Garden)" />
                <button type="submit" class="btn-accent sm">Save</button>
              </form>
              <div v-if="presets.length" class="aspect-row">
                <button
                  v-for="pr in presets"
                  :key="pr.id"
                  type="button"
                  class="pill-chip"
                  :class="{ active: selectedPreset?.id === pr.id }"
                  @click="applyPreset(pr)"
                >{{ pr.name }}</button>
              </div>
              <div v-if="selectedPreset" class="preset-manage">
                <span class="muted-sm">{{ selectedPreset.name }}</span>
                <button type="button" class="text-btn danger-txt" @click="pendingDeletePreset = selectedPreset">Remove preset</button>
              </div>
            </div>

            <button
              v-if="photo.ai_feedback?.suggested_edits"
              type="button"
              class="btn-outline full"
              @click="applyAiEdits"
            >
              ✦ Apply AI suggested edits
            </button>

            <div class="dr-head">
              <span class="eyebrow">ASPECT RATIO</span>
              <button type="button" class="text-btn" @click="resetEdits">Reset all</button>
            </div>
            <div class="aspect-row">
              <button
                v-for="a in (['original', '4:5', '1:1', '3:2', '16:9'] as const)"
                :key="a"
                type="button"
                class="pill-chip"
                :class="{ active: (edits.aspect || 'original') === a }"
                @click="edits.aspect = a"
              >{{ a }}</button>
            </div>

            <div class="sliders">
              <label v-for="s in SLIDERS" :key="s.key" class="slider-row" @dblclick="zeroSlider(s.key)">
                <div class="slider-meta">
                  <span>{{ s.label }}</span>
                  <span class="mono" :class="{ lit: edits[s.key] !== 0 }">{{ edits[s.key] > 0 ? `+${edits[s.key]}` : edits[s.key] }}</span>
                </div>
                <input v-model.number="edits[s.key]" type="range" :min="s.min" :max="s.max" step="1" @input="scheduleHistogram" />
              </label>
            </div>

            <div class="dr-foot">
              <button type="button" class="btn-accent full" :disabled="saving" @click="saveEdits">
                {{ saving ? 'Saving…' : 'Save edits' }}
              </button>
              <button type="button" class="btn-outline full" :disabled="downloading" @click="downloadEdited">
                {{ downloading ? 'Exporting…' : 'Download full-res edited JPEG' }}
              </button>
            </div>
          </div>

          <div v-else class="rail-pane">
            <div class="meta-form">
              <label class="field">
                <span class="eyebrow">TITLE</span>
                <input v-model="editTitle" type="text" placeholder="Photo title" />
              </label>
              <label class="field">
                <span class="eyebrow">CAPTION / STORY</span>
                <textarea v-model="editCaption" rows="3" placeholder="Notes about this shot…" />
              </label>
              <button type="button" class="btn-outline sm" :disabled="metaSaving" @click="saveMeta">
                {{ metaSaving ? 'Saving…' : 'Save details' }}
              </button>
            </div>

            <div class="col-section">
              <div class="dr-head">
                <span class="eyebrow">COLLECTIONS</span>
                <button type="button" class="text-btn" @click="showNewCol = !showNewCol">+ New</button>
              </div>
              <form v-if="showNewCol" class="new-col-row" @submit.prevent="addCollection">
                <input v-model="newColName" type="text" placeholder="Collection name" />
                <button type="submit" class="btn-accent sm">Add</button>
              </form>
              <div v-if="collections.length" class="col-chips">
                <button
                  v-for="c in collections"
                  :key="c.id"
                  type="button"
                  class="pill-chip"
                  :class="{ active: assignedIds.has(c.id) }"
                  :disabled="colSaving"
                  @click="toggleCollection(c.id)"
                >
                  {{ assignedIds.has(c.id) ? '✓' : '+' }} {{ c.name }}
                </button>
              </div>
              <p v-else class="muted-sm">No collections yet.</p>
            </div>

            <div class="exif-sheet">
              <span class="eyebrow">TECHNICAL SHEET</span>
              <div v-for="x in exifItems" :key="x.label" class="exif-row">
                <small>{{ x.label }}</small>
                <b class="mono">{{ x.value }}</b>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>

    <Transition name="fs-fade">
    <div v-if="showFullscreen && photo" class="fs-backdrop" role="dialog" aria-modal="true" @keydown.esc="closeFullscreen">
      <div class="fs-top">
        <span class="stage-title">{{ photo.title || 'Untitled' }}</span>
        <div class="fs-controls">
          <div class="zoom-capsule" role="group" aria-label="Zoom controls">
            <button type="button" class="zc-btn" :disabled="zoom <= 1" title="Zoom out" @click="setZoom(zoom - 0.35, true)">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12" /></svg>
            </button>
            <button type="button" class="zc-val mono" title="Reset zoom" @click="setZoom(1, true)">{{ Math.round(zoom * 100) }}%</button>
            <button type="button" class="zc-btn" :disabled="zoom >= 4" title="Zoom in" @click="setZoom(zoom + 0.35, true)">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
            </button>
          </div>
          <button
            type="button"
            class="compare-inline"
            @pointerdown="showBefore = true"
            @pointerup="showBefore = false"
            @pointerleave="showBefore = false"
            @pointercancel="showBefore = false"
          >
            {{ showBefore ? 'ORIGINAL' : 'BEFORE' }}
          </button>
          <button type="button" class="icon-pill" title="Close fullscreen" @click="closeFullscreen">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
          </button>
        </div>
      </div>
      <div
        class="fs-stage"
        :class="{ zoomed: zoom > 1 }"
        @wheel.prevent="onWheelZoom"
        @pointerdown="onPanStart"
        @pointermove="onPanMove"
        @pointerup="onPanEnd"
        @pointercancel="onPanEnd"
        @click="onStageClick"
      >
        <img
          :src="photo.url"
          :alt="photo.title || ''"
          crossorigin="anonymous"
          draggable="false"
          class="fs-img"
          :class="{ smooth: smoothZoom }"
          :style="{ filter: filterStyle, transform: `translate3d(${panX}px, ${panY}px, 0) scale(${zoom})` }"
        />
      </div>
    </div>
    </Transition>

    <div v-if="pendingDeletePreset" class="confirm-backdrop" role="dialog" aria-modal="true" @click.self="pendingDeletePreset = null">
      <div class="confirm-panel">
        <span class="eyebrow">DELETE PRESET</span>
        <h2>Remove "{{ pendingDeletePreset.name }}"?</h2>
        <p>Existing saved photo edits stay untouched.</p>
        <div class="confirm-actions">
          <button type="button" class="btn-outline sm" @click="pendingDeletePreset = null">Cancel</button>
          <button type="button" class="btn-danger-solid" @click="confirmDeletePreset">Remove</button>
        </div>
      </div>
    </div>

    <div v-if="showDeleteModal" class="confirm-backdrop" role="dialog" aria-modal="true" aria-labelledby="del-title" @click.self="!deleting && (showDeleteModal = false)">
      <div class="confirm-panel">
        <span class="eyebrow">DELETE PHOTO</span>
        <h2 id="del-title">Remove "{{ photo?.title || 'Untitled' }}"?</h2>
        <p>This permanently deletes the photo from Cloudinary and Nexus. This action cannot be undone.</p>
        <div class="confirm-actions">
          <button type="button" class="btn-outline sm" :disabled="deleting" @click="showDeleteModal = false">Cancel</button>
          <button type="button" class="btn-danger-solid" :disabled="deleting" @click="confirmDelete">{{ deleting ? 'Deleting…' : 'Delete photo' }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.darkroom { position: relative; min-height: calc(100vh - 90px); }
.ambient-glow { position: fixed; inset: -12%; background-size: cover; background-position: center; filter: blur(90px) saturate(1.3); opacity: 0.2; pointer-events: none; z-index: 0; }

.studio-shell { position: relative; z-index: 1; display: grid; grid-template-columns: minmax(0, 1fr) 390px; gap: 28px; align-items: start; min-height: calc(100vh - 110px); }
@media (max-width: 1020px) {
  .studio-shell { grid-template-columns: 1fr; }
  .print-stage { position: relative !important; height: auto !important; }
  .studio-rail { max-height: none !important; }
}

.print-stage { position: sticky; top: 20px; height: calc(100vh - 110px); display: flex; flex-direction: column; gap: 12px; }
.stage-top { display: flex; align-items: center; gap: 12px; }
.back-pill { padding: 6px 14px; border-radius: 999px; border: 1px solid var(--line-strong); background: rgba(0, 0, 0, 0.35); backdrop-filter: blur(12px); color: var(--ink); text-decoration: none; font-size: 12px; font-weight: 600; white-space: nowrap; }
.back-pill:hover { border-color: var(--acc); color: var(--acc); }
.stage-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--font-serif); font-size: 20px; color: var(--ink); }
.stage-actions { display: flex; gap: 6px; }
.icon-pill { width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--line-strong); background: rgba(0, 0, 0, 0.35); backdrop-filter: blur(12px); color: var(--ink); font-size: 14px; cursor: pointer; display: grid; place-items: center; }
.icon-pill:hover { border-color: var(--acc); color: var(--acc); }
.icon-pill.active { color: var(--acc); border-color: var(--acc); background: color-mix(in srgb, var(--acc) 18%, transparent); }
.icon-pill.danger:hover { border-color: #ef4444; color: #f87171; }

.print-frame { flex: 1; min-height: 320px; display: grid; place-items: center; border-radius: 22px; background: rgba(5, 8, 8, 0.72); border: 1px solid color-mix(in srgb, var(--line-strong) 75%, transparent); padding: clamp(12px, 2vw, 22px); overflow: hidden; }
.print-mat { position: relative; max-width: 100%; max-height: 100%; display: grid; place-items: center; border-radius: 10px; overflow: hidden; box-shadow: 0 28px 80px rgba(0, 0, 0, 0.72); }
.print-img { display: block; max-width: 100%; max-height: calc(100vh - 260px); width: auto; height: auto; object-fit: contain; transition: filter 0.08s linear; }
.print-img.zoomable { cursor: zoom-in; }
.split-orig { position: absolute; inset: 0; pointer-events: none; }
.split-hit { position: absolute; inset: 0; cursor: ew-resize; z-index: 3; }
.split-line { position: absolute; top: 0; bottom: 0; width: 2px; background: rgba(255, 255, 255, 0.9); transform: translateX(-1px); pointer-events: none; }
.split-knob { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); padding: 4px 8px; border-radius: 999px; background: rgba(0, 0, 0, 0.72); border: 1px solid rgba(255, 255, 255, 0.65); color: #fff; font-size: 11px; font-weight: 700; white-space: nowrap; }
.stage-fab-row { position: absolute; right: 12px; bottom: 12px; display: flex; gap: 6px; z-index: 4; }
.compare-fab.active { border-color: var(--acc); color: var(--acc); }
.hist-wrap { display: flex; flex-direction: column; gap: 6px; padding-bottom: 12px; border-bottom: 1px solid var(--line); }
.hist-head { display: flex; justify-content: space-between; align-items: center; }
.hist-help {
  margin-left: 6px;
  padding: 0;
  width: 17px;
  height: 17px;
  border-radius: 50%;
  border: 1px solid var(--line-strong);
  background: transparent;
  color: var(--ink-3);
  font-family: var(--font-sans);
  font-size: 10px;
  font-weight: 600;
  line-height: 1;
  vertical-align: middle;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.hist-help:hover { border-color: var(--acc); color: var(--acc); }
.hist-guide { font-size: 11.5px; line-height: 1.45; color: var(--ink-2); padding: 8px 10px; border-radius: 10px; background: var(--tint); border: 1px solid var(--line); }
.hist-guide p { margin: 0; }
.hist-guide p + p { margin-top: 4px; }
.clip-dots { display: flex; gap: 4px; }
.clip-dot { width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center; font-family: var(--font-mono); font-size: 9px; font-weight: 700; border: 1px solid var(--line); color: var(--ink-3); }
.clip-dot.on { border-color: #3b82f6; color: #60a5fa; background: rgba(59, 130, 246, 0.16); }
.clip-dot.hi.on { border-color: #ef4444; color: #f87171; background: rgba(239, 68, 68, 0.16); }
.hist-canvas { width: 100%; height: 68px; border-radius: 10px; background: rgba(0, 0, 0, 0.35); border: 1px solid var(--line); }
.preset-section { display: flex; flex-direction: column; gap: 8px; padding-bottom: 12px; border-bottom: 1px solid var(--line); }
.preset-manage { display: flex; justify-content: space-between; align-items: center; }
.danger-txt { color: #f87171; }
.fs-backdrop { position: fixed; inset: 0; z-index: 90; background: #040707; display: flex; flex-direction: column; }
.fs-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 20px; border-bottom: 1px solid var(--line); }
.fs-controls { display: flex; align-items: center; gap: 10px; }
.zoom-capsule { display: inline-flex; align-items: center; height: 34px; border-radius: 999px; border: 1px solid var(--line-strong); background: rgba(255, 255, 255, 0.05); overflow: hidden; }
.zc-btn { width: 34px; height: 34px; border: 0; background: transparent; color: var(--ink); display: grid; place-items: center; cursor: pointer; padding: 0; }
.zc-btn:hover:not(:disabled) { color: var(--acc); background: rgba(255, 255, 255, 0.06); }
.zc-btn:disabled { opacity: 0.35; cursor: not-allowed; }
.zc-val { height: 34px; min-width: 54px; padding: 0 8px; border: 0; border-left: 1px solid var(--line); border-right: 1px solid var(--line); background: transparent; color: var(--ink); font-size: 11px; line-height: 1; display: grid; place-items: center; cursor: pointer; }
.zc-val:hover { color: var(--acc); }
.compare-inline { height: 34px; border: 1px solid rgba(255,255,255,0.28); background: rgba(255,255,255,0.06); color: #fff; border-radius: 999px; padding: 0 14px; font-family: var(--font-mono); font-size: 10px; font-weight: 700; letter-spacing: 0.08em; display: inline-flex; align-items: center; cursor: pointer; }
.fs-stage { flex: 1; display: grid; place-items: center; overflow: hidden; cursor: zoom-in; user-select: none; touch-action: none; contain: strict; }
.fs-stage.zoomed { cursor: grab; }
.fs-stage.zoomed:active { cursor: grabbing; }
.fs-img { max-width: 94vw; max-height: 86vh; object-fit: contain; transform-origin: center center; will-change: transform; backface-visibility: hidden; }
.fs-img.smooth { transition: transform 0.38s cubic-bezier(0.22, 1, 0.36, 1); }
.fs-fade-enter-active, .fs-fade-leave-active { transition: opacity 0.2s ease; }
.fs-fade-enter-from, .fs-fade-leave-to { opacity: 0; }
.vignette-layer { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(circle, transparent 42%, rgba(0, 0, 0, 0.95) 100%); }
.compare-fab { border: 1px solid rgba(255, 255, 255, 0.28); background: rgba(0, 0, 0, 0.62); color: #fff; backdrop-filter: blur(10px); border-radius: 999px; padding: 6px 12px; font-family: var(--font-mono); font-size: 9.5px; font-weight: 800; letter-spacing: 0.1em; cursor: pointer; }

.filmstrip { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 18px; padding: 6px 10px; }
.fs-item { font-size: 11px; color: var(--ink-2); letter-spacing: 0.04em; }
.fs-item + .fs-item::before { content: '·'; margin-right: 18px; color: var(--ink-3); }
.fs-item.muted { color: var(--ink-3); }

.studio-rail { display: flex; flex-direction: column; gap: 16px; min-width: 0; max-height: calc(100vh - 110px); border-left: 1px solid var(--line); padding-left: 24px; }
@media (max-width: 1020px) { .studio-rail { border-left: 0; padding-left: 0; border-top: 1px solid var(--line); padding-top: 20px; } }

.mode-tabs { display: flex; gap: 22px; border-bottom: 1px solid var(--line); }
.mode-tabs button { position: relative; border: 0; background: transparent; padding: 8px 0 12px; font-size: 13px; font-weight: 600; color: var(--ink-3); cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
.mode-tabs button.active { color: var(--ink); }
.mode-tabs button.active::after { content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; background: var(--acc); }
.dot { width: 6px; height: 6px; border-radius: 50%; background: var(--acc); }

.rail-scroll { overflow-y: auto; overflow-x: hidden; padding: 4px 10px 0 4px; flex: 1; min-width: 0; }
.rail-pane { display: flex; flex-direction: column; gap: 18px; padding-bottom: 28px; min-width: 0; }
.eyebrow { font-family: var(--font-mono); font-size: 9.5px; font-weight: 800; letter-spacing: 0.14em; color: var(--acc); display: block; }
.mono { font-family: var(--font-mono); }

.score-hero { display: flex; align-items: center; gap: 16px; }
.score-ring { width: 68px; height: 68px; border-radius: 50%; flex-shrink: 0; background: conic-gradient(var(--acc) var(--pct), var(--line) 0); display: grid; place-items: center; padding: 4px; }
.score-inner { width: 100%; height: 100%; border-radius: 50%; background: var(--bg, #071211); display: flex; align-items: baseline; justify-content: center; padding-top: 17px; gap: 1px; }
.score-inner strong { font-family: var(--font-serif); font-size: 26px; font-weight: 400; color: var(--ink); line-height: 1; }
.score-inner small { font-size: 10px; color: var(--ink-3); }
.score-summary { margin: 0; font-size: 13px; line-height: 1.5; color: var(--ink-2); }

.coach-prompt { display: flex; flex-direction: column; gap: 8px; }
.coach-prompt textarea, .field input, .field textarea, .new-col-row input {
  box-sizing: border-box;
  width: 100%;
  max-width: 100%;
  background: var(--tint);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 10px 12px;
  color: var(--ink);
  font: inherit;
  font-size: 12.5px;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}
.coach-prompt textarea:focus, .field input:focus, .field textarea:focus, .new-col-row input:focus {
  outline: none;
  border-color: var(--acc);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--acc) 22%, transparent);
}

.dials-section { display: flex; flex-direction: column; gap: 6px; border-top: 1px solid var(--line); padding-top: 16px; }
.dials-list { display: flex; flex-direction: column; }
.dial-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--line); }
.dial-row small { font-family: var(--font-mono); font-size: 9.5px; letter-spacing: 0.1em; color: var(--ink-3); }
.dial-val { display: inline-flex; align-items: center; gap: 6px; text-align: right; }
.dial-val strong { font-size: 12.5px; color: var(--acc); font-weight: 700; }
.dial-now { font-size: 11px; color: var(--ink-3); }
.dial-why { margin: 8px 0 0; font-size: 12.5px; line-height: 1.5; color: var(--ink-2); }

.critique-block { display: flex; flex-direction: column; gap: 4px; border-top: 1px solid var(--line); padding-top: 14px; }
.critique-block p, .critique-block ul { margin: 0; font-size: 12.5px; line-height: 1.55; color: var(--ink-2); }
.critique-block ul { padding-left: 16px; }

.dr-head { display: flex; justify-content: space-between; align-items: center; }
.text-btn { border: 0; background: transparent; color: var(--ink-3); font-size: 11.5px; font-weight: 600; cursor: pointer; }
.text-btn:hover { color: var(--acc); }
.aspect-row, .col-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.pill-chip { border: 1px solid var(--line); background: transparent; color: var(--ink-2); border-radius: 999px; padding: 5px 11px; font-size: 11.5px; font-weight: 600; cursor: pointer; text-transform: capitalize; }
.pill-chip.active { border-color: var(--acc); background: color-mix(in srgb, var(--acc) 16%, transparent); color: var(--acc); }

.sliders { display: flex; flex-direction: column; gap: 12px; }
.slider-row { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; color: var(--ink-2); cursor: default; }
.slider-meta { display: flex; justify-content: space-between; }
.slider-meta .lit { color: var(--acc); font-weight: 700; }
.slider-row input[type='range'] { accent-color: var(--acc); width: 100%; }
.dr-foot { display: flex; flex-direction: column; gap: 8px; padding-top: 8px; }

.meta-form { display: flex; flex-direction: column; gap: 10px; }
.field { display: flex; flex-direction: column; gap: 5px; }
.col-section { display: flex; flex-direction: column; gap: 10px; border-top: 1px solid var(--line); padding-top: 16px; }
.new-col-row { display: flex; gap: 8px; }
.exif-sheet { display: flex; flex-direction: column; border-top: 1px solid var(--line); padding-top: 16px; }
.exif-row { display: flex; justify-content: space-between; gap: 12px; padding: 9px 0; border-bottom: 1px solid var(--line); }
.exif-row small { font-family: var(--font-mono); font-size: 10px; letter-spacing: 0.08em; color: var(--ink-3); }
.exif-row b { font-size: 12px; color: var(--ink); text-align: right; }

.btn-accent, .btn-outline, .btn-danger-solid { border-radius: 999px; padding: 9px 16px; font-size: 12.5px; font-weight: 700; cursor: pointer; }
.btn-accent { border: 0; background: var(--acc); color: #06211e; }
.btn-outline { border: 1px solid var(--line-strong); background: transparent; color: var(--ink); }
.btn-outline:hover { border-color: var(--acc); color: var(--acc); }
.btn-danger-solid { border: 0; background: #dc2626; color: #fff; }
.btn-accent.sm, .btn-outline.sm { padding: 6px 14px; font-size: 12px; width: fit-content; }
.btn-accent.full, .btn-outline.full { width: 100%; }
button:disabled { opacity: 0.5; cursor: not-allowed; }

.confirm-backdrop { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.72); backdrop-filter: blur(8px); display: grid; place-items: center; z-index: 80; padding: 20px; }
.confirm-panel { width: min(440px, 100%); background: var(--bg-2, #0d1d1c); border: 1px solid var(--line-strong); border-radius: 20px; padding: 24px; display: flex; flex-direction: column; gap: 10px; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55); }
.confirm-panel h2 { margin: 0; font-family: var(--font-serif); font-size: 26px; font-weight: 400; color: var(--ink); }
.confirm-panel p { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--ink-2); }
.confirm-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 10px; }

.err-banner { padding: 9px 12px; border: 1px solid #ef4444; border-radius: 10px; color: #fca5a5; font-size: 12.5px; }
.muted-sm { margin: 0; font-size: 12.5px; color: var(--ink-3); }
.loading-box { padding: 72px 0; text-align: center; color: var(--ink-3); }

.grid-overlay { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 3; }
.grid-overlay line { stroke: rgba(255, 255, 255, 0.55); stroke-width: 0.35; }
.skill-mini { display: flex; flex-direction: column; gap: 8px; padding-top: 12px; border-top: 1px solid var(--line); }
.sm-row { display: flex; flex-direction: column; gap: 3px; }
.sm-meta { display: flex; justify-content: space-between; font-size: 12px; color: var(--ink-2); }
.sm-meta strong { color: var(--ink); font-size: 11px; }
.sm-track { height: 4px; border-radius: 999px; background: var(--tint); overflow: hidden; }
.sm-fill { height: 100%; background: var(--acc); border-radius: 999px; }
.drill-section { display: flex; flex-direction: column; gap: 8px; padding: 14px 0; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
.drill-title { font-family: var(--font-serif); font-size: 20px; font-weight: 400; color: var(--ink); }
.drill-copy { margin: 0; font-size: 13px; line-height: 1.45; color: var(--ink-2); }
.drill-meta { font-size: 11px; color: var(--acc); }
.drill-goal { margin: 0; font-size: 12px; color: var(--ink-3); }
.retry-link { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--line); text-decoration: none; color: var(--ink); }
.retry-link img { width: 48px; height: 48px; object-fit: cover; border-radius: 8px; flex-shrink: 0; }
.retry-link div { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.retry-link strong { font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.retry-link span { font-size: 11px; color: var(--acc); }
</style>
