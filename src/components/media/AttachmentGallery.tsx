import { useRef, useState } from 'react'
import { Camera, FileText, Film, Image as ImageIcon, Paperclip, Pencil, Play, Share2, Trash2, X } from 'lucide-react'
import { Button, IconButton } from '@/components/ui/controls'
import { Sheet } from '@/components/ui/overlays'
import { useOrbit } from '@/store/useOrbitStore'
import { apiUploadMedia } from '@/services/apiClient'
import { env } from '@/services/env'
import { pickNativePhoto } from '@/platform/media'
import { isNativePlatform } from '@/platform/runtime'
import { saveAndShareText } from '@/platform/files'
import { toast } from '@/store/ui'
import type { ID, MediaAttachment, MediaType, RecordKind } from '@/types'

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function detectType(mime: string, name: string): MediaType {
  if (mime.startsWith('image/') || /\.(jpg|jpeg|png|webp|heic)$/i.test(name)) return 'image'
  if (mime.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(name)) return 'video'
  return 'document'
}

export function AttachmentGallery({
  projectId,
  entityKind,
  entityId,
  canEdit = true,
  isFinancial = false,
}: {
  projectId?: ID
  entityKind: RecordKind | 'project' | 'unit' | 'message'
  entityId: ID
  canEdit?: boolean
  isFinancial?: boolean
}) {
  const all = useOrbit((s) => s.db.mediaAttachments)
  const addMedia = useOrbit((s) => s.addMediaAttachment)
  const updateMedia = useOrbit((s) => s.updateMediaAttachment)
  const deleteMedia = useOrbit((s) => s.deleteMediaAttachment)
  const users = useOrbit((s) => s.db.users)

  const items = (all ?? []).filter((a) => a.entityKind === entityKind && a.entityId === entityId)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [preview, setPreview] = useState<MediaAttachment | null>(null)
  const [editing, setEditing] = useState<MediaAttachment | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editDesc, setEditDesc] = useState('')
  const [uploading, setUploading] = useState(false)

  async function handleNativeCamera() {
    const photo = await pickNativePhoto()
    if (!photo) return
    let remoteUrl = photo.thumb || ''
    if (env.dataMode === 'api' && env.apiBaseUrl && photo.thumb?.startsWith('data:')) {
      try {
        const blob = await fetch(photo.thumb).then((r) => r.blob())
        const fd = new FormData()
        fd.append('file', blob, photo.name)
        fd.append('entityKind', entityKind)
        fd.append('entityId', entityId)
        if (projectId) fd.append('projectId', projectId)
        fd.append('title', photo.name.replace(/\.[^.]+$/, ''))
        fd.append('description', 'Captured directly from site mobile camera.')
        fd.append('category', 'Photo')
        fd.append('isFinancial', String(isFinancial))
        const uploaded = await apiUploadMedia(fd)
        remoteUrl = uploaded.url.startsWith('http') ? uploaded.url : `${env.apiBaseUrl}${uploaded.url}`
      } catch {
        /* keep local data URL when offline */
      }
    }
    addMedia({
      projectId,
      entityKind,
      entityId,
      mediaType: 'image',
      category: 'Photo',
      title: photo.name.replace(/\.[^.]+$/, ''),
      description: 'Captured directly from site mobile camera.',
      fileName: photo.name,
      url: remoteUrl,
      thumbUrl: remoteUrl,
      mimeType: 'image/jpeg',
      sizeBytes: photo.size,
      isFinancial,
    })
    toast('Site photo attached')
  }

  async function handleFilePick(files: FileList | null) {
    if (!files?.length) return
    setUploading(true)
    const list = Array.from(files)
    for (const file of list) {
      const mediaType = detectType(file.type, file.name)
      const category = mediaType === 'image' ? 'Photo' : mediaType === 'video' ? 'Site video' : 'Document'
      const title = file.name.replace(/\.[^.]+$/, '')
      const description = `${mediaType === 'video' ? 'Site walkthrough video' : mediaType === 'image' ? 'Site photo evidence' : 'Supporting project document'} (${formatBytes(file.size)}).`
      let finalUrl = URL.createObjectURL(file)
      if (env.dataMode === 'api' && env.apiBaseUrl) {
        try {
          const fd = new FormData()
          fd.append('file', file)
          fd.append('entityKind', entityKind)
          fd.append('entityId', entityId)
          if (projectId) fd.append('projectId', projectId)
          fd.append('title', title)
          fd.append('description', description)
          fd.append('category', category)
          fd.append('isFinancial', String(isFinancial))
          const uploaded = await apiUploadMedia(fd)
          finalUrl = uploaded.url.startsWith('http') ? uploaded.url : `${env.apiBaseUrl}${uploaded.url}`
        } catch {
          /* offline fallback uses local object URL */
        }
      }
      addMedia({
        projectId,
        entityKind,
        entityId,
        mediaType,
        category,
        title,
        description,
        fileName: file.name,
        url: finalUrl,
        thumbUrl: mediaType === 'image' ? finalUrl : undefined,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        isFinancial,
      })
    }
    setUploading(false)
    toast(`Attached ${list.length} ${list.length === 1 ? 'file' : 'files'}`)
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-label font-medium text-ink">
          Attachments ({items.length})
        </span>
        {canEdit && (
          <div className="flex items-center gap-1.5">
            {isNativePlatform() && (
              <Button size="sm" icon={<Camera size={14} />} onClick={() => void handleNativeCamera()}>
                Camera
              </Button>
            )}
            <Button size="sm" icon={<Paperclip size={14} />} disabled={uploading} onClick={() => fileInputRef.current?.click()}>
              {uploading ? 'Uploading…' : 'Add image / video / doc'}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,video/mp4,video/webm,video/quicktime,.pdf,.doc,.docx,.xls,.xlsx,.csv,.dwg"
              className="hidden"
              onChange={(e) => {
                void handleFilePick(e.target.files)
                e.target.value = ''
              }}
            />
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <p className="rounded-control border border-dashed border-line-strong px-3 py-4 text-center text-meta text-ink-3">
          No photos, videos, or documents attached yet.
        </p>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {items.map((att) => {
            const uploader = users.find((u) => u.id === att.uploadedById)?.name ?? 'Site team'
            return (
              <div
                key={att.id}
                className="flex gap-3 rounded-panel bg-surface p-2.5 shadow-card"
              >
                <button
                  type="button"
                  onClick={() => setPreview(att)}
                  className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-control bg-subtle text-ink-2"
                >
                  {att.mediaType === 'image' && (att.thumbUrl || att.url) ? (
                    <img src={att.thumbUrl || att.url} alt={att.title} className="size-full object-cover" />
                  ) : att.mediaType === 'video' ? (
                    <div className="flex flex-col items-center gap-0.5 text-tint">
                      <Film size={20} />
                      <span className="flex items-center gap-0.5 text-[10px] font-medium">
                        <Play size={10} /> Video
                      </span>
                    </div>
                  ) : (
                    <FileText size={22} className="text-tint" />
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => setPreview(att)}
                      className="truncate text-left text-label font-medium text-ink hover:text-tint"
                    >
                      {att.title}
                    </button>
                    {canEdit && (
                      <div className="flex shrink-0 items-center">
                        <IconButton
                          label="Edit attachment info"
                          onClick={() => {
                            setEditing(att)
                            setEditTitle(att.title)
                            setEditDesc(att.description)
                          }}
                        >
                          <Pencil size={13} />
                        </IconButton>
                        <IconButton
                          label="Delete attachment"
                          onClick={() => {
                            deleteMedia(att.id)
                            toast('Attachment deleted')
                          }}
                        >
                          <Trash2 size={13} className="text-bad" />
                        </IconButton>
                      </div>
                    )}
                  </div>
                  <p className="line-clamp-2 text-meta text-ink-2">{att.description}</p>
                  <p className="mt-1 text-micro text-ink-3">
                    {att.mediaType.toUpperCase()} · {formatBytes(att.sizeBytes)} · {uploader}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {preview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreview(null)}
        >
          <div
            className="w-full max-w-[720px] overflow-hidden rounded-sheet bg-surface shadow-float"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-label font-semibold text-ink">{preview.title}</p>
                <p className="truncate text-meta text-ink-2">{preview.fileName} · {formatBytes(preview.sizeBytes)}</p>
              </div>
              <div className="flex items-center gap-1">
                <IconButton
                  label="Share attachment details"
                  onClick={() =>
                    void saveAndShareText(
                      `${preview.fileName}.txt`,
                      `${preview.title}\n${preview.description}\nFile: ${preview.fileName}`,
                      preview.title,
                    )
                  }
                >
                  <Share2 size={16} />
                </IconButton>
                <IconButton label="Close preview" onClick={() => setPreview(null)}>
                  <X size={18} />
                </IconButton>
              </div>
            </div>
            <div className="flex max-h-[65vh] items-center justify-center bg-canvas p-4">
              {preview.mediaType === 'image' ? (
                <img src={preview.url} alt={preview.title} className="max-h-[60vh] rounded-control object-contain" />
              ) : preview.mediaType === 'video' ? (
                <video src={preview.url} controls playsInline className="max-h-[60vh] w-full rounded-control bg-black" />
              ) : (
                <div className="flex flex-col items-center gap-3 py-10 text-center">
                  <FileText size={42} className="text-tint" />
                  <p className="text-body font-medium text-ink">{preview.fileName}</p>
                  <p className="max-w-md text-label text-ink-2">{preview.description}</p>
                </div>
              )}
            </div>
            <div className="border-t border-line px-4 py-3 text-label text-ink-2">
              {preview.description}
            </div>
          </div>
        </div>
      )}

      {editing && (
        <Sheet
          title="Edit attachment details"
          onClose={() => setEditing(null)}
          footer={
            <>
              <Button onClick={() => setEditing(null)}>Cancel</Button>
              <Button
                variant="primary"
                onClick={() => {
                  updateMedia(editing.id, { title: editTitle.trim() || editing.title, description: editDesc.trim() })
                  toast('Attachment details updated')
                  setEditing(null)
                }}
              >
                Save details
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <label className="block">
              <span className="text-label font-medium text-ink">Title</span>
              <input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-body max-md:h-12"
              />
            </label>
            <label className="block">
              <span className="text-label font-medium text-ink">Description</span>
              <textarea
                rows={3}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="mt-1 w-full rounded-control border border-line-strong bg-surface p-3 text-body"
              />
            </label>
          </div>
        </Sheet>
      )}
    </div>
  )
}

export { ImageIcon }
