import { createContext, useContext, useState, type ReactNode } from 'react'

const VoiceSession = createContext<[boolean, (value: boolean) => void] | null>(null)

export function VoiceAnswerSession({ children }: { children: ReactNode }) {
  const state = useState(false)
  return <VoiceSession.Provider value={state}>{children}</VoiceSession.Provider>
}

export function useVoiceSession() {
  const local = useState(false)
  return useContext(VoiceSession) ?? local
}

