<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import {
  createPhotoCollection,
  deletePhotoCollection,
  fetchPhotoCollections,
  fetchPhotoStats,
  fetchPhotos,
  uploadPhoto,
  type PhotoChallenge,
  type PhotoCollection,
  type PhotoRecord,
} from '@services/photography/photography.service'

const photos = ref<PhotoRecord[]>([])
const collections = ref<PhotoCollection[]>([])
const activeChallenge = ref<PhotoChallenge | null>(null)
const challengeDaysLeft = computed(() => {
  if (!activeChallenge.value) return null
  const ms = new Date(activeChallenge.value.ends_at).getTime() - Date.now()
  return Math.max(0, Math.ceil(ms / 86_400_000))
})
const cameras = ref<string[]>([])
const lenses = ref<string[]>([])
const apertures = ref<string[]>([])
const loading = ref(true)
const error = ref<string | null>(null)

const selectedCollection = ref<number | undefined>(undefined)
const selectedCamera = ref('')
const selectedLens = ref('')
const selectedAperture = ref('')
const minScore = ref<number | undefined>(undefined)
const featuredOnly = ref(false)
const sortBy = ref<'newest' | 'oldest' | 'taken'>('newest')

const showUpload = ref(false)
const uploading = ref(false)
const uploadFile = ref<File | null>(null)
const uploadTitle = ref('')
const uploadCaption = ref('')
const uploadPreview = ref<string | null>(null)
const dragOver = ref(false)

const newCollectionName = ref('')
const showNewCollection = ref(false)
const pendingDeleteCol = ref<PhotoCollection | null>(null)
const deletingCol = ref(false)

const selectedCollectionObj = computed(() =>
  selectedCollection.value === undefined
    ? null
    : collections.value.find((c) => c.id === selectedCollection.value) ?? null,
)
const hasFilters = computed(
  () =>
    selectedCollection.value !== undefined ||
    selectedCamera.value !== '' ||
    selectedLens.value !== '' ||
    selectedAperture.value !== '' ||
    minScore.value !== undefined ||
    featuredOnly.value,
)

let loadSeq = 0

async function load(): Promise<void> {
  const seq = ++loadSeq
  loading.value = true
  error.value = null
  try {
    const [listRes, colRes, statsRes] = await Promise.all([
      fetchPhotos({
        collection_id: selectedCollection.value,
        camera: selectedCamera.value || undefined,
        lens: selectedLens.value || undefined,
        aperture: selectedAperture.value || undefined,
        min_score: minScore.value,
        featured: featuredOnly.value || undefined,
        sort: sortBy.value,
      }),
      fetchPhotoCollections(),
      fetchPhotoStats().catch(() => null),
    ])
    if (seq !== loadSeq) return
    photos.value = listRes.data
    cameras.value = listRes.meta.cameras
    lenses.value = listRes.meta.lenses ?? []
    apertures.value = listRes.meta.apertures ?? []
    collections.value = colRes
    activeChallenge.value = statsRes?.active_challenge ?? null
  } catch {
    if (seq !== loadSeq) return
    error.value = 'Could not load photography vault.'
  } finally {
    if (seq === loadSeq) loading.value = false
  }
}

function setFile(file: File | null): void {
  if (uploadPreview.value) URL.revokeObjectURL(uploadPreview.value)
  uploadFile.value = file
  uploadPreview.value = file ? URL.createObjectURL(file) : null
  if (file && !uploadTitle.value) {
    uploadTitle.value = file.name.replace(/\.[^.]+$/, '')
  }
}

function onFileInput(ev: Event): void {
  const input = ev.target as HTMLInputElement
  setFile(input.files?.[0] ?? null)
}

function onDrop(ev: DragEvent): void {
  dragOver.value = false
  const f = ev.dataTransfer?.files?.[0] ?? null
  if (f && f.type.startsWith('image/')) setFile(f)
}

async function submitUpload(): Promise<void> {
  if (!uploadFile.value || uploading.value) return
  uploading.value = true
  try {
    const fd = new FormData()
    fd.append('file', uploadFile.value)
    if (uploadTitle.value.trim()) fd.append('title', uploadTitle.value.trim())
    if (uploadCaption.value.trim()) fd.append('caption', uploadCaption.value.trim())
    if (selectedCollection.value) fd.append('collection_ids[]', String(selectedCollection.value))
    const created = await uploadPhoto(fd)
    photos.value = [created, ...photos.value]
    showUpload.value = false
    setFile(null)
    uploadTitle.value = ''
    uploadCaption.value = ''
  } catch {
    error.value = 'Upload failed. Check Cloudinary config and file size (max 20 MB).'
  } finally {
    uploading.value = false
  }
}

async function submitCollection(): Promise<void> {
  const name = newCollectionName.value.trim()
  if (!name) return
  try {
    const c = await createPhotoCollection(name)
    collections.value = [...collections.value, c].sort((a, b) => a.name.localeCompare(b.name))
    newCollectionName.value = ''
    showNewCollection.value = false
  } catch {
    error.value = 'Could not create collection.'
  }
}

async function confirmDeleteCollection(): Promise<void> {
  const target = pendingDeleteCol.value
  if (!target || deletingCol.value) return
  deletingCol.value = true
  try {
    await deletePhotoCollection(target.id)
    collections.value = collections.value.filter((c) => c.id !== target.id)
    if (selectedCollection.value === target.id) {
      selectedCollection.value = undefined
      void load()
    }
    pendingDeleteCol.value = null
  } catch {
    error.value = 'Could not remove collection.'
    pendingDeleteCol.value = null
  } finally {
    deletingCol.value = false
  }
}

function exifSummary(p: PhotoRecord): string {
  return [p.focal_length, p.aperture, p.shutter_speed, p.iso ? `ISO ${p.iso}` : null]
    .filter(Boolean)
    .join(' · ')
}

onMounted(() => void load())
</script>

<template>
  <div class="photo-page">
    <header class="page-head">
      <div>
        <span class="eyebrow">PERSONAL ARCHIVE</span>
        <h1>Photography</h1>
        <p class="sub">Cloudinary-backed showcase, EXIF ledger &amp; Gemini photo coach.</p>
      </div>
      <div class="head-actions">
        <RouterLink to="/photography/progress" class="btn-ghost btn-link">Progress</RouterLink>
        <button type="button" class="btn-ghost" @click="showNewCollection = !showNewCollection">+ Collection</button>
        <button type="button" class="btn-primary" @click="showUpload = true">Upload photo</button>
      </div>
    </header>

    <div v-if="activeChallenge" class="challenge-banner">
      <div class="cb-copy">
        <span class="eyebrow">
          ACTIVE CHALLENGE<template v-if="challengeDaysLeft !== null"> · {{ challengeDaysLeft }}D LEFT</template>
        </span>
        <strong>{{ activeChallenge.title }}</strong>
        <p>{{ activeChallenge.prompt }}</p>
      </div>
      <RouterLink to="/photography/progress" class="btn-primary btn-link sm-cta">View challenge →</RouterLink>
    </div>

    <form v-if="showNewCollection" class="new-col-bar" @submit.prevent="submitCollection">
      <input v-model="newCollectionName" type="text" placeholder="Collection name (e.g. Cape Town Golden Hour)" />
      <button type="submit" class="btn-primary">Create</button>
      <button type="button" class="btn-ghost" @click="showNewCollection = false">Cancel</button>
    </form>

    <div class="filter-strip">
      <div class="chips">
        <button type="button" class="chip" :class="{ active: selectedCollection === undefined && !featuredOnly }" @click="selectedCollection = undefined; featuredOnly = false; load()">All</button>
        <button type="button" class="chip" :class="{ active: featuredOnly }" @click="featuredOnly = !featuredOnly; load()">★ Featured</button>
        <button
          v-for="col in collections"
          :key="col.id"
          type="button"
          class="chip"
          :class="{ active: selectedCollection === col.id }"
          @click="selectedCollection = selectedCollection === col.id ? undefined : col.id; load()"
        >
          <span>{{ col.name }}</span>
          <small v-if="col.photos_count != null">{{ col.photos_count }}</small>
        </button>
      </div>

      <div class="filter-right">
        <select v-if="cameras.length" v-model="selectedCamera" class="sel" @change="load">
          <option value="">All cameras</option>
          <option v-for="cam in cameras" :key="cam" :value="cam">{{ cam }}</option>
        </select>
        <select v-if="lenses.length" v-model="selectedLens" class="sel" @change="load">
          <option value="">All lenses</option>
          <option v-for="l in lenses" :key="l" :value="l">{{ l }}</option>
        </select>
        <select v-if="apertures.length" v-model="selectedAperture" class="sel" @change="load">
          <option value="">Any f-stop</option>
          <option v-for="ap in apertures" :key="ap" :value="ap">{{ ap }}</option>
        </select>
        <select v-model="minScore" class="sel" @change="load">
          <option :value="undefined">Any score</option>
          <option :value="6">6+ / 10</option>
          <option :value="7">7+ / 10</option>
          <option :value="8">8+ / 10</option>
        </select>
        <select v-model="sortBy" class="sel" @change="load">
          <option value="newest">Newest added</option>
          <option value="taken">Date taken</option>
          <option value="oldest">Oldest</option>
        </select>
      </div>
    </div>

    <div v-if="selectedCollectionObj" class="col-manage-bar">
      <div class="col-manage-copy">
        <span class="eyebrow">COLLECTION</span>
        <strong>{{ selectedCollectionObj.name }}</strong>
        <span class="col-count mono">{{ selectedCollectionObj.photos_count ?? photos.length }} {{ (selectedCollectionObj.photos_count ?? photos.length) === 1 ? 'photo' : 'photos' }}</span>
      </div>
      <div class="col-manage-actions">
        <button type="button" class="btn-ghost sm" @click="showUpload = true">+ Add photo</button>
        <button type="button" class="btn-danger-ghost sm" @click="pendingDeleteCol = selectedCollectionObj">Remove collection</button>
      </div>
    </div>

    <div v-if="error" class="err-banner">{{ error }}</div>

    <div v-if="loading" class="masonry">
      <div v-for="n in 8" :key="n" class="skel-tile" />
    </div>

    <div v-else-if="!photos.length" class="empty-stage">
      <h3>No photos yet</h3>
      <p>{{ hasFilters ? 'Try clearing your filters.' : 'Upload your first shot to start building your feed and getting AI critiques.' }}</p>
      <button type="button" class="btn-primary" @click="showUpload = true">Upload photo</button>
    </div>

    <div v-else class="masonry">
      <RouterLink v-for="p in photos" :key="p.id" :to="`/photography/${p.id}`" class="tile">
        <img :src="p.thumb_url || p.url" :alt="p.title || 'Photo'" loading="lazy" />
        <div class="tile-overlay">
          <div class="tile-top">
            <span v-if="p.is_featured" class="pill">★</span>
            <span v-if="p.ai_feedback" class="pill score">{{ p.ai_feedback.score }}/10</span>
          </div>
          <div class="tile-bottom">
            <strong>{{ p.title || 'Untitled' }}</strong>
            <span v-if="exifSummary(p)" class="mono">{{ exifSummary(p) }}</span>
          </div>
        </div>
      </RouterLink>
    </div>

    <div v-if="showUpload" class="modal-backdrop" @click.self="showUpload = false">
      <div class="modal-panel">
        <header>
          <h2>Upload photo</h2>
          <button type="button" class="btn-ghost" @click="showUpload = false">Close</button>
        </header>

    <div v-if="activeChallenge" class="challenge-banner">
      <div class="cb-copy">
        <span class="eyebrow">
          ACTIVE CHALLENGE<template v-if="challengeDaysLeft !== null"> · {{ challengeDaysLeft }}D LEFT</template>
        </span>
        <strong>{{ activeChallenge.title }}</strong>
        <p>{{ activeChallenge.prompt }}</p>
      </div>
      <RouterLink to="/photography/progress" class="btn-primary btn-link sm-cta">View challenge →</RouterLink>
    </div>

        <div
          class="dropzone"
          :class="{ over: dragOver }"
          @dragover.prevent="dragOver = true"
          @dragleave="dragOver = false"
          @drop.prevent="onDrop"
        >
          <img v-if="uploadPreview" :src="uploadPreview" alt="" class="preview-img" />
          <template v-else>
            <p>Drop a photo here or choose a file</p>
            <small>Stored directly on Cloudinary · EXIF extracted automatically</small>
          </template>
          <input type="file" accept="image/*" @change="onFileInput" />
        </div>

        <label class="field">
          <span>Title</span>
          <input v-model="uploadTitle" type="text" placeholder="Optional title" />
        </label>
        <label class="field">
          <span>Notes / caption</span>
          <textarea v-model="uploadCaption" rows="2" placeholder="What were you going for? Gemini uses this as context." />
        </label>

        <div class="modal-foot">
          <button type="button" class="btn-ghost" @click="showUpload = false">Cancel</button>
          <button type="button" class="btn-primary" :disabled="!uploadFile || uploading" @click="submitUpload">
            {{ uploading ? 'Uploading…' : 'Save to Cloudinary' }}
          </button>
        </div>
      </div>
    </div>
    <div v-if="pendingDeleteCol" class="modal-backdrop" role="dialog" aria-modal="true" @click.self="!deletingCol && (pendingDeleteCol = null)">
      <div class="modal-panel confirm-sm">
        <span class="eyebrow">DELETE COLLECTION</span>
        <h2>Remove "{{ pendingDeleteCol.name }}"?</h2>
        <p class="confirm-copy">Photos inside stay safe on Cloudinary and in your gallery.</p>
        <div class="modal-foot">
          <button type="button" class="btn-ghost" :disabled="deletingCol" @click="pendingDeleteCol = null">Cancel</button>
          <button type="button" class="btn-danger-solid" :disabled="deletingCol" @click="confirmDeleteCollection">{{ deletingCol ? 'Removing…' : 'Remove' }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.photo-page { display: flex; flex-direction: column; gap: 22px; padding-bottom: 60px; }
.page-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; border-bottom: 1px solid var(--line); padding-bottom: 18px; }
.eyebrow { font-family: var(--font-mono); font-size: 10px; font-weight: 800; letter-spacing: 0.14em; color: var(--acc); }
h1 { margin: 4px 0 0; font-family: var(--font-serif); font-size: clamp(38px, 5vw, 52px); font-weight: 400; line-height: 1; }
.sub { margin: 6px 0 0; font-size: 13.5px; color: var(--ink-2); }
.head-actions { display: flex; gap: 10px; }

.btn-primary, .btn-ghost { border-radius: 999px; padding: 9px 18px; font-size: 13px; font-weight: 600; cursor: pointer; }
.btn-primary { border: 0; background: var(--acc); color: #06211e; }
.btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-ghost { border: 1px solid var(--line-strong); background: transparent; color: var(--ink); }
.btn-ghost:hover { border-color: var(--acc); color: var(--acc); }
.btn-link { text-decoration: none; display: inline-flex; align-items: center; }
.challenge-banner {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 18px;
  flex-wrap: wrap;
  padding: 16px 0;
  border-bottom: 1px solid var(--line);
}
.cb-copy { display: flex; flex-direction: column; gap: 4px; min-width: 0; flex: 1; }
.cb-copy strong { font-family: var(--font-serif); font-size: 24px; font-weight: 400; color: var(--ink); line-height: 1.1; }
.cb-copy p { margin: 0; font-size: 13px; color: var(--ink-2); max-width: 66ch; }
.sm-cta { flex-shrink: 0; }

.new-col-bar { display: flex; gap: 10px; flex-wrap: wrap; }
.new-col-bar input { flex: 1; min-width: 220px; background: var(--tint); border: 1px solid var(--line); border-radius: 999px; padding: 9px 16px; color: var(--ink); }

.filter-strip { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.chips { display: flex; gap: 8px; flex-wrap: wrap; }
.chip { border: 1px solid var(--line); background: transparent; color: var(--ink-2); border-radius: 999px; padding: 6px 14px; font-size: 12.5px; font-weight: 600; cursor: pointer; }
.chip.active { border-color: var(--acc); color: var(--acc); background: color-mix(in srgb, var(--acc) 14%, transparent); }
.chip small { opacity: 0.65; margin-left: 4px; }
.col-manage-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  padding: 14px 0;
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
}
.col-manage-copy { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; }
.col-manage-copy strong { font-family: var(--font-serif); font-size: 24px; font-weight: 400; color: var(--ink); line-height: 1; }
.col-count { font-size: 11px; color: var(--ink-3); }
.col-manage-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.btn-ghost.sm, .btn-danger-ghost.sm { padding: 6px 14px; font-size: 12px; border-radius: 999px; font-weight: 600; cursor: pointer; }
.btn-danger-ghost { border: 1px solid rgba(239, 68, 68, 0.45); background: transparent; color: #f87171; }
.btn-danger-ghost:hover { border-color: #ef4444; background: rgba(239, 68, 68, 0.12); }
.confirm-sm { width: min(420px, 100%); }
.confirm-copy { margin: 0; font-size: 13.5px; color: var(--ink-2); line-height: 1.5; }
.btn-danger-solid { border: 0; background: #dc2626; color: #fff; border-radius: 999px; padding: 9px 18px; font-size: 13px; font-weight: 600; cursor: pointer; }
.btn-danger-solid:disabled { opacity: 0.5; cursor: not-allowed; }
.filter-right { display: flex; gap: 8px; flex-wrap: wrap; }
.sel { background: var(--tint); border: 1px solid var(--line); border-radius: 999px; padding: 6px 12px; color: var(--ink); font-size: 12.5px; }

.err-banner { padding: 10px 14px; border: 1px solid #ef4444; border-radius: 10px; color: #fca5a5; font-size: 13px; }
.empty-stage { text-align: center; padding: 64px 20px; border: 1px dashed var(--line-strong); border-radius: 18px; display: flex; flex-direction: column; align-items: center; gap: 10px; }
.empty-stage h3 { margin: 0; font-family: var(--font-serif); font-size: 28px; font-weight: 400; }
.empty-stage p { margin: 0; color: var(--ink-3); font-size: 13.5px; }

.masonry { columns: 3 280px; column-gap: 16px; }
.skel-tile { break-inside: avoid; height: 280px; margin-bottom: 16px; border-radius: 16px; background: var(--tint); animation: pulse 1.2s ease-in-out infinite alternate; }
@keyframes pulse { from { opacity: 0.35; } to { opacity: 0.8; } }

.tile {
  position: relative;
  display: block;
  break-inside: avoid;
  margin-bottom: 16px;
  border-radius: 16px;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--line) 80%, transparent);
  background: #070b0a;
  text-decoration: none;
  color: #fff;
  box-shadow: 0 12px 30px -18px rgba(0, 0, 0, 0.75);
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.25s ease;
}
.tile:hover { transform: translateY(-2px); border-color: color-mix(in srgb, var(--acc) 45%, var(--line)); }
.tile img { display: block; width: 100%; height: auto; transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1); }
.tile:hover img { transform: scale(1.035); }
.tile-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 14px;
  background: linear-gradient(180deg, rgba(0,0,0,0.34) 0%, transparent 38%, rgba(0,0,0,0.78) 100%);
  opacity: 0;
  transition: opacity 0.24s ease;
}
.tile:hover .tile-overlay { opacity: 1; }
.tile-top { display: flex; justify-content: space-between; gap: 8px; }
.pill { padding: 3px 9px; border-radius: 999px; background: rgba(0,0,0,0.58); font-size: 11px; font-weight: 700; backdrop-filter: blur(10px); }
.pill.score { color: var(--acc); border: 1px solid color-mix(in srgb, var(--acc) 35%, transparent); }
.tile-bottom { display: flex; flex-direction: column; gap: 3px; }
.tile-bottom strong { font-family: var(--font-serif); font-size: 18px; font-weight: 400; letter-spacing: 0.01em; }
.mono { font-family: var(--font-mono); font-size: 10.5px; opacity: 0.85; letter-spacing: 0.03em; }

.modal-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.68); backdrop-filter: blur(6px); display: grid; place-items: center; z-index: 60; padding: 20px; }
.modal-panel { width: min(520px, 100%); background: var(--bg-2, #0d1d1c); border: 1px solid var(--line-strong); border-radius: 20px; padding: 22px; display: flex; flex-direction: column; gap: 14px; }
.modal-panel header { display: flex; justify-content: space-between; align-items: center; }
.modal-panel h2 { margin: 0; font-family: var(--font-serif); font-size: 28px; font-weight: 400; }
.dropzone { position: relative; min-height: 180px; border: 1.5px dashed var(--line-strong); border-radius: 14px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 16px; text-align: center; cursor: pointer; }
.dropzone.over { border-color: var(--acc); background: color-mix(in srgb, var(--acc) 8%, transparent); }
.dropzone input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.preview-img { max-height: 220px; width: auto; border-radius: 10px; }
.field { display: flex; flex-direction: column; gap: 6px; font-size: 12.5px; color: var(--ink-2); }
.field input, .field textarea { background: var(--tint); border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; color: var(--ink); font: inherit; }
.modal-foot { display: flex; justify-content: flex-end; gap: 10px; }
</style>
