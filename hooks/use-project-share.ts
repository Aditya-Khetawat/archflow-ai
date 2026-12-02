"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"

/** Roles the owner can give a collaborator. */
export type CollaboratorAccess = "editor" | "viewer"

export interface ProjectSharePerson {
  email: string | null
  displayName: string
  avatarUrl: string | null
  role: "owner" | "collaborator"
  access: "owner" | CollaboratorAccess
}

export interface ProjectShareData {
  projectId: string
  projectName: string
  canManage: boolean
  owner: ProjectSharePerson
  collaborators: ProjectSharePerson[]
}

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) {
    return error.message
  }

  return fallback
}

async function parseResponseError(response: Response, fallback: string) {
  const body = (await response.json().catch(() => null)) as { error?: string } | null
  return body?.error ?? fallback
}

async function requestProjectShare(projectId: string) {
  const response = await fetch(`/api/projects/${projectId}/collaborators`, {
    cache: "no-store",
  })

  if (!response.ok) {
    throw new Error(await parseResponseError(response, "Unable to load access details"))
  }

  const body = (await response.json()) as { share: ProjectShareData }
  return body.share
}

export function useProjectShare(projectId: string, open: boolean) {
  const [data, setData] = useState<ProjectShareData | null>(null)
  const [inviteEmail, setInviteEmail] = useState("")
  const [inviteRole, setInviteRole] = useState<CollaboratorAccess>("editor")
  const [changingEmail, setChangingEmail] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [removingEmail, setRemovingEmail] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!open) return

    let cancelled = false

    void requestProjectShare(projectId)
      .then((share) => {
        if (!cancelled) {
          setData(share)
          setError(null)
        }
      })
      .catch((loadError) => {
        if (!cancelled) {
          setError(getErrorMessage(loadError, "Unable to load access details"))
        }
      })

    return () => {
      cancelled = true
    }
  }, [open, projectId])

  const reload = async () => {
      try {
        const share = await requestProjectShare(projectId)
        setData(share)
      } catch (reloadError) {
        setError(getErrorMessage(reloadError, "Unable to refresh access list"))
      }
  }

  const invite = async () => {
    if (!inviteEmail.trim()) return

    setSubmitting(true)
    setError(null)

    try {
      const response = await fetch(`/api/projects/${projectId}/collaborators`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
      })

      if (!response.ok) {
        throw new Error(await parseResponseError(response, "Unable to invite collaborator"))
      }

      toast.success(`Invited ${inviteEmail.trim().toLowerCase()} as ${inviteRole === "viewer" ? "a viewer" : "an editor"}`)
      setInviteEmail("")
      await reload()
    } catch (inviteError) {
      setError(getErrorMessage(inviteError, "Unable to invite collaborator"))
    } finally {
      setSubmitting(false)
    }
  }

  const remove = async (email: string) => {
    setRemovingEmail(email)
    setError(null)

    try {
      const response = await fetch(`/api/projects/${projectId}/collaborators`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email }),
      })

      if (!response.ok) {
        throw new Error(await parseResponseError(response, "Unable to remove collaborator"))
      }

      toast.success(`Removed ${email}`)
      await reload()
    } catch (removeError) {
      setError(getErrorMessage(removeError, "Unable to remove collaborator"))
    } finally {
      setRemovingEmail(null)
    }
  }

  const changeRole = async (email: string, role: CollaboratorAccess) => {
    setChangingEmail(email)
    setError(null)

    try {
      const response = await fetch(`/api/projects/${projectId}/collaborators`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, role }),
      })

      if (!response.ok) {
        throw new Error(await parseResponseError(response, "Unable to change role"))
      }

      toast.success(role === "viewer" ? `${email} can now only view` : `${email} can now edit`)
      await reload()
    } catch (changeError) {
      setError(getErrorMessage(changeError, "Unable to change role"))
    } finally {
      setChangingEmail(null)
    }
  }

  const copyLink = async () => {
    const projectUrl = `${window.location.origin}/editor/${projectId}`

    try {
      await navigator.clipboard.writeText(projectUrl)
      toast.success("Link copied")
      setCopied(true)
      window.setTimeout(() => {
        setCopied(false)
      }, 1500)
    } catch {
      setError("Unable to copy link to clipboard")
    }
  }

  return {
    data,
    inviteEmail,
    loading: open && data === null && error === null,
    submitting,
    removingEmail,
    error,
    copied,
    setInviteEmail,
    inviteRole,
    setInviteRole,
    changingEmail,
    changeRole,
    invite,
    remove,
    copyLink,
  }
}
