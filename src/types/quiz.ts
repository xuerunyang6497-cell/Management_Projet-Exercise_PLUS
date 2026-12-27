export type AnswerLetter = 'A' | 'B' | 'C' | 'D'
export type AnswerStatus = 'correct' | 'wrong'

export interface Unit {
  id: number
  title: string
  zhTitle: string
  start: number
  end: number
}

export interface Question {
  number: number
  question: string
  questionZh: string
  options: Record<AnswerLetter, string>
  optionsZh: Record<AnswerLetter, string>
  unit: number
  answer: AnswerLetter
  answerText: string
  answerTextZh: string
  explanation: string
  referenceQuestion: number
}

export interface QuestionBank {
  title: string
  subtitle: string
  source: string
  questionCount: number
  units: Unit[]
  questions: Question[]
}

export interface AnswerRecord {
  answer: AnswerLetter
  status: AnswerStatus
}

export type AnswerHistory = Record<number, AnswerRecord>
export type ViewName = 'practice' | 'wrong' | 'stats' | 'result'
export type QuizMode = 'sequential' | 'random'
export type LanguageMode = 'bilingual' | 'chinese' | 'english'
export type UnitFilter = 'all' | number
