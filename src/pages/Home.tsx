import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowUpDown,
  BarChart3,
  BookOpenCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  ClipboardCheck,
  Eye,
  Languages,
  ListChecks,
  Play,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Target,
  Trash2,
  Trophy,
  X,
} from 'lucide-react'
import type {
  AnswerHistory,
  AnswerLetter,
  LanguageMode,
  Question,
  QuestionBank,
  QuizMode,
  UnitFilter,
  ViewName,
} from '@/types/quiz'

const STORAGE_KEY = 'operations-quiz-history-v1'
const LANGUAGE_KEY = 'operations-quiz-language-v1'
const LETTERS: AnswerLetter[] = ['A', 'B', 'C', 'D']

function readLanguageMode(): LanguageMode {
  const saved = window.localStorage.getItem(LANGUAGE_KEY)
  return saved === 'chinese' || saved === 'english' || saved === 'bilingual' ? saved : 'bilingual'
}

function readHistory(): AnswerHistory {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    return saved ? JSON.parse(saved) : {}
  } catch {
    return {}
  }
}

function orderQuestions(questions: Question[], mode: QuizMode) {
  const ordered = [...questions].sort((a, b) => a.number - b.number)
  if (mode === 'sequential') return ordered
  for (let index = ordered.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1))
    ;[ordered[index], ordered[target]] = [ordered[target], ordered[index]]
  }
  return ordered
}

interface OptionProps {
  letter: AnswerLetter
  text: string
  textZh: string
  languageMode: LanguageMode
  selected?: AnswerLetter
  revealed?: boolean
  correct: AnswerLetter
  onSelect: (letter: AnswerLetter) => void
}

function OptionButton({ letter, text, textZh, languageMode, selected, revealed = false, correct, onSelect }: OptionProps) {
  const answered = Boolean(selected) || revealed
  const isSelected = selected === letter
  const isCorrect = answered && letter === correct
  const isWrong = answered && isSelected && letter !== correct
  const state = isCorrect ? 'correct' : isWrong ? 'wrong' : answered ? 'muted' : 'idle'
  return (
    <button
      type="button"
      className={`option-button option-${state}`}
      onClick={() => onSelect(letter)}
      disabled={answered}
      aria-label={`选项 ${letter}：${languageMode === 'chinese' ? textZh : languageMode === 'english' ? text : `${text}；${textZh}`}`}
      data-testid={`option-${letter}`}
    >
      <span className="option-letter" aria-hidden="true">{letter}</span>
      <span className="option-copy">
        {languageMode !== 'chinese' && <span className="option-text" lang="en">{text}</span>}
        {languageMode !== 'english' && <span className="option-translation" lang="zh-CN">{textZh}</span>}
      </span>
      <span className="option-icon" aria-hidden="true">
        {isCorrect && <Check size={20} strokeWidth={2.4} />}
        {isWrong && <X size={20} strokeWidth={2.4} />}
      </span>
    </button>
  )
}

interface NavProps {
  active: ViewName
  onChange: (view: ViewName) => void
  wrongCount: number
  mobile?: boolean
}

function Navigation({ active, onChange, wrongCount, mobile = false }: NavProps) {
  const items = [
    { id: 'practice' as const, label: '刷题练习', icon: BookOpenCheck },
    { id: 'wrong' as const, label: '错题本', icon: ClipboardCheck, badge: wrongCount },
    { id: 'stats' as const, label: '学习统计', icon: BarChart3 },
  ]
  return (
    <nav className={mobile ? 'mobile-nav' : 'side-nav'} aria-label="主要导航">
      {items.map((item) => {
        const Icon = item.icon
        const isActive = active === item.id || (active === 'result' && item.id === 'practice')
        return (
          <button
            type="button"
            key={item.id}
            className={isActive ? 'nav-button nav-active' : 'nav-button'}
            onClick={() => onChange(item.id)}
            aria-current={isActive ? 'page' : undefined}
            data-testid={`nav-${item.id}${mobile ? '-mobile' : ''}`}
          >
            <Icon size={19} aria-hidden="true" />
            <span>{item.label}</span>
            {Boolean(item.badge) && <span className="nav-badge">{item.badge}</span>}
          </button>
        )
      })}
    </nav>
  )
}

export default function Home() {
  const [bank, setBank] = useState<QuestionBank | null>(null)
  const [loadError, setLoadError] = useState('')
  const [history, setHistory] = useState<AnswerHistory>(readHistory)
  const [view, setView] = useState<ViewName>('practice')
  const [unitFilter, setUnitFilter] = useState<UnitFilter>('all')
  const [mode, setMode] = useState<QuizMode>('sequential')
  const [languageMode, setLanguageMode] = useState<LanguageMode>(readLanguageMode)
  const [sessionQuestions, setSessionQuestions] = useState<Question[]>([])
  const [sessionAnswers, setSessionAnswers] = useState<Record<number, AnswerLetter>>({})
  const [sessionRevealed, setSessionRevealed] = useState<Record<number, boolean>>({})
  const [currentIndex, setCurrentIndex] = useState(0)
  const [sessionLabel, setSessionLabel] = useState('全部题目')

  useEffect(() => {
    const controller = new AbortController()
    fetch('data/questions.json', { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`题库加载失败（${response.status}）`)
        return response.json() as Promise<QuestionBank>
      })
      .then((data) => {
        setBank(data)
        setSessionQuestions(data.questions)
      })
      .catch((error: Error) => {
        if (error.name !== 'AbortError') setLoadError(error.message)
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(history))
  }, [history])

  useEffect(() => {
    window.localStorage.setItem(LANGUAGE_KEY, languageMode)
  }, [languageMode])

  const beginSession = useCallback((questions: Question[], nextMode: QuizMode, label: string) => {
    setSessionQuestions(orderQuestions(questions, nextMode))
    setSessionAnswers({})
    setSessionRevealed({})
    setCurrentIndex(0)
    setSessionLabel(label)
    setView('practice')
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [])

  const filteredQuestions = useCallback((filter: UnitFilter) => {
    if (!bank) return []
    return filter === 'all' ? bank.questions : bank.questions.filter((item) => item.unit === filter)
  }, [bank])

  const handleFilter = (filter: UnitFilter) => {
    setUnitFilter(filter)
    const label = filter === 'all'
      ? '全部题目'
      : `单元 ${filter} · ${bank?.units.find((unit) => unit.id === filter)?.zhTitle ?? ''}`
    beginSession(filteredQuestions(filter), mode, label)
  }

  const handleMode = (nextMode: QuizMode) => {
    setMode(nextMode)
    beginSession(filteredQuestions(unitFilter), nextMode, sessionLabel)
  }

  const restartSession = () => {
    if (Object.keys(sessionAnswers).length > 0 && !window.confirm('重新开始会清空本组作答，学习统计仍会保留。继续吗？')) return
    beginSession(sessionQuestions, mode, sessionLabel)
  }

  const currentQuestion = sessionQuestions[currentIndex]
  const currentAnswer = currentQuestion ? sessionAnswers[currentQuestion.number] : undefined
  const currentRevealed = currentQuestion ? Boolean(sessionRevealed[currentQuestion.number]) : false

  const answerQuestion = useCallback((letter: AnswerLetter) => {
    if (!currentQuestion || sessionAnswers[currentQuestion.number] || sessionRevealed[currentQuestion.number]) return
    const status = letter === currentQuestion.answer ? 'correct' : 'wrong'
    setSessionAnswers((previous) => ({ ...previous, [currentQuestion.number]: letter }))
    setHistory((previous) => ({
      ...previous,
      [currentQuestion.number]: { answer: letter, status },
    }))
  }, [currentQuestion, sessionAnswers, sessionRevealed])

  const revealAnswer = useCallback(() => {
    if (!currentQuestion || sessionAnswers[currentQuestion.number]) return
    setSessionRevealed((previous) => ({ ...previous, [currentQuestion.number]: true }))
  }, [currentQuestion, sessionAnswers])

  const goNext = useCallback(() => {
    if (!currentQuestion || (!sessionAnswers[currentQuestion.number] && !sessionRevealed[currentQuestion.number])) return
    if (currentIndex >= sessionQuestions.length - 1) {
      setView('result')
      window.scrollTo({ top: 0, behavior: 'auto' })
    } else {
      setCurrentIndex((index) => index + 1)
    }
  }, [currentIndex, currentQuestion, sessionAnswers, sessionQuestions.length, sessionRevealed])

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (view !== 'practice' || !currentQuestion) return
      const target = event.target as HTMLElement
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      const letter = event.key.toUpperCase() as AnswerLetter
      if (LETTERS.includes(letter) && !currentAnswer && !currentRevealed) {
        event.preventDefault()
        answerQuestion(letter)
      } else if (event.key === 'Enter' && (currentAnswer || currentRevealed)) {
        event.preventDefault()
        goNext()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [answerQuestion, currentAnswer, currentQuestion, currentRevealed, goNext, view])

  const answeredCount = Object.keys(history).length
  const correctCount = Object.values(history).filter((item) => item.status === 'correct').length
  const wrongCount = Object.values(history).filter((item) => item.status === 'wrong').length
  const accuracy = answeredCount ? Math.round((correctCount / answeredCount) * 100) : 0
  const wrongQuestions = useMemo(
    () => bank?.questions.filter((item) => history[item.number]?.status === 'wrong') ?? [],
    [bank, history],
  )
  const sessionCorrect = sessionQuestions.filter(
    (item) => sessionAnswers[item.number] === item.answer,
  ).length
  const sessionAnswered = Object.keys(sessionAnswers).length
  const sessionAccuracy = sessionAnswered ? Math.round((sessionCorrect / sessionAnswered) * 100) : 0

  const clearHistory = () => {
    if (!window.confirm('确定清除全部学习记录吗？此操作无法撤销。')) return
    setHistory({})
    beginSession(filteredQuestions(unitFilter), mode, sessionLabel)
  }

  if (loadError) {
    return (
      <main className="status-page">
        <CircleAlert size={36} aria-hidden="true" />
        <h1>题库暂时无法加载</h1>
        <p>{loadError}</p>
        <button type="button" className="primary-button" onClick={() => window.location.reload()}>
          <RefreshCw size={18} />重新加载
        </button>
      </main>
    )
  }

  if (!bank || !currentQuestion) {
    return (
      <main className="status-page" aria-live="polite">
        <BookOpenCheck size={36} aria-hidden="true" />
        <h1>正在准备题库</h1>
        <p>载入 59 道中英对照选择题与解析…</p>
      </main>
    )
  }

  const currentUnit = bank.units.find((unit) => unit.id === currentQuestion.unit)

  const palette = (
    <div className="question-palette">
      {sessionQuestions.map((item, index) => {
        const answer = sessionAnswers[item.number]
        const status = answer ? (answer === item.answer ? 'correct' : 'wrong') : sessionRevealed[item.number] ? 'revealed' : 'unanswered'
        return (
          <button
            type="button"
            key={item.number}
            className={`palette-button palette-${status} ${index === currentIndex ? 'palette-current' : ''}`}
            onClick={() => {
              setCurrentIndex(index)
              setView('practice')
            }}
            aria-label={`本组第 ${index + 1} 题，原题号 ${item.number}，${status === 'correct' ? '答对' : status === 'wrong' ? '答错' : status === 'revealed' ? '已看答案' : '未作答'}`}
            aria-current={index === currentIndex ? 'step' : undefined}
          >
            {index + 1}
          </button>
        )
      })}
    </div>
  )

  return (
    <div className="app-shell">
      <aside className="desktop-sidebar">
        <div className="brand">
          <span className="brand-mark"><BookOpenCheck size={23} aria-hidden="true" /></span>
          <div><strong>知练</strong><span>中英对照刷题器</span></div>
        </div>
        <Navigation active={view} onChange={setView} wrongCount={wrongCount} />
        <div className="sidebar-summary">
          <div className="summary-line"><span>已练习</span><strong>{answeredCount}<small> / 59</small></strong></div>
          <div className="progress-track" role="progressbar" aria-label="总练习进度" aria-valuenow={answeredCount} aria-valuemax={59}>
            <span style={{ transform: `scaleX(${answeredCount / 59})` }} />
          </div>
          <div className="summary-pair"><span>正确率 {accuracy}%</span><span>错题 {wrongCount}</span></div>
        </div>
        <p className="storage-note">学习记录仅保存在当前浏览器</p>
      </aside>

      <div className="main-column">
        <header className="mobile-header">
          <div className="brand">
            <span className="brand-mark"><BookOpenCheck size={21} aria-hidden="true" /></span>
            <div><strong>知练</strong><span>运营管理</span></div>
          </div>
          <span className="mobile-score">{accuracy}% 正确率</span>
        </header>
        <div className="mobile-nav-wrap">
          <Navigation active={view} onChange={setView} wrongCount={wrongCount} mobile />
        </div>

        {view === 'practice' && (
          <main className="workspace" data-testid="practice-view">
            <section className="practice-area">
              <div className="page-heading">
                <div>
                  <h1>刷题练习</h1>
                  <p>{sessionLabel} · 共 {sessionQuestions.length} 题</p>
                </div>
                <button type="button" className="icon-text-button" onClick={restartSession}>
                  <RotateCcw size={17} />重新开始
                </button>
              </div>

              <div className="filter-panel" aria-label="练习设置">
                <div className="filter-row">
                  <span className="filter-label">范围</span>
                  <div className="filter-options">
                    <button type="button" className={unitFilter === 'all' ? 'filter-chip chip-active' : 'filter-chip'} onClick={() => handleFilter('all')} aria-pressed={unitFilter === 'all'}>全部 59</button>
                    {bank.units.map((unit) => (
                      <button type="button" key={unit.id} className={unitFilter === unit.id ? 'filter-chip chip-active' : 'filter-chip'} onClick={() => handleFilter(unit.id)} aria-pressed={unitFilter === unit.id}>单元 {unit.id}</button>
                    ))}
                  </div>
                </div>
                <div className="filter-row">
                  <span className="filter-label">顺序</span>
                  <div className="filter-options">
                    <button type="button" className={mode === 'sequential' ? 'filter-chip chip-active' : 'filter-chip'} onClick={() => handleMode('sequential')} aria-pressed={mode === 'sequential'}><ArrowUpDown size={15} />顺序练习</button>
                    <button type="button" className={mode === 'random' ? 'filter-chip chip-active' : 'filter-chip'} onClick={() => handleMode('random')} aria-pressed={mode === 'random'}><Shuffle size={15} />随机练习</button>
                  </div>
                </div>
                <div className="filter-row">
                  <span className="filter-label">语言</span>
                  <div className="filter-options" aria-label="题目显示语言">
                    <button type="button" className={languageMode === 'bilingual' ? 'filter-chip chip-active' : 'filter-chip'} onClick={() => setLanguageMode('bilingual')} aria-pressed={languageMode === 'bilingual'} data-testid="language-bilingual"><Languages size={15} />中英对照</button>
                    <button type="button" className={languageMode === 'chinese' ? 'filter-chip chip-active' : 'filter-chip'} onClick={() => setLanguageMode('chinese')} aria-pressed={languageMode === 'chinese'} data-testid="language-chinese">仅中文</button>
                    <button type="button" className={languageMode === 'english' ? 'filter-chip chip-active' : 'filter-chip'} onClick={() => setLanguageMode('english')} aria-pressed={languageMode === 'english'} data-testid="language-english">仅英文</button>
                  </div>
                </div>
              </div>

              <article className="question-card" key={currentQuestion.number}>
                <div className="question-meta">
                  <span>Unit {currentQuestion.unit} · {currentUnit?.zhTitle}</span>
                  <span className="question-position">{currentIndex + 1} / {sessionQuestions.length}</span>
                </div>
                <div className="progress-track question-progress" role="progressbar" aria-label="本组进度" aria-valuenow={currentIndex + 1} aria-valuemax={sessionQuestions.length}>
                  <span style={{ transform: `scaleX(${(currentIndex + 1) / sessionQuestions.length})` }} />
                </div>
                <div className="question-number">原题 {String(currentQuestion.number).padStart(2, '0')}</div>
                <div className="question-title-group">
                  {languageMode === 'chinese' ? (
                    <h2 className="question-text question-text-zh" lang="zh-CN">{currentQuestion.questionZh}</h2>
                  ) : (
                    <>
                      <h2 className="question-text" lang="en">{currentQuestion.question}</h2>
                      {languageMode === 'bilingual' && <p className="question-translation" lang="zh-CN">{currentQuestion.questionZh}</p>}
                    </>
                  )}
                </div>
                <div className="options-list">
                  {LETTERS.map((letter) => (
                    <OptionButton
                      key={letter}
                      letter={letter}
                      text={currentQuestion.options[letter]}
                      textZh={currentQuestion.optionsZh[letter]}
                      languageMode={languageMode}
                      selected={currentAnswer}
                      revealed={currentRevealed}
                      correct={currentQuestion.answer}
                      onSelect={answerQuestion}
                    />
                  ))}
                </div>

                {!currentAnswer && !currentRevealed && (
                  <button
                    type="button"
                    className="text-button reveal-answer-button"
                    onClick={revealAnswer}
                    title="直接显示正确答案和解析，不计入对错统计"
                    data-testid="reveal-answer"
                  >
                    <Eye size={17} />不会？查看答案
                  </button>
                )}

                {(currentAnswer || currentRevealed) && (
                  <div className={`answer-feedback ${!currentAnswer && currentRevealed ? 'feedback-revealed' : currentAnswer === currentQuestion.answer ? 'feedback-correct' : 'feedback-wrong'}`} role="status" aria-live="polite" data-testid="answer-feedback">
                    <div className="feedback-heading">
                      {!currentAnswer && currentRevealed ? <Eye size={21} /> : currentAnswer === currentQuestion.answer ? <Check size={21} /> : <X size={21} />}
                      <strong>{!currentAnswer && currentRevealed ? `正确答案：${currentQuestion.answer}` : currentAnswer === currentQuestion.answer ? '回答正确' : `回答错误，正确答案是 ${currentQuestion.answer}`}</strong>
                    </div>
                    <p className="correct-answer">
                      <b>{currentQuestion.answer}. </b>
                      {languageMode !== 'chinese' && <span className="answer-english" lang="en">{currentQuestion.answerText}</span>}
                      {languageMode !== 'english' && <span className="answer-chinese" lang="zh-CN">{currentQuestion.answerTextZh}</span>}
                    </p>
                    <div className="explanation">
                      <strong>解析</strong>
                      <p>{currentQuestion.explanation}</p>
                    </div>
                  </div>
                )}

                <div className="question-actions">
                  <button type="button" className="secondary-button" onClick={() => setCurrentIndex((index) => Math.max(0, index - 1))} disabled={currentIndex === 0}>
                    <ChevronLeft size={18} />上一题
                  </button>
                  <span className="keyboard-hint">A–D 作答 · Enter 下一题</span>
                  <button type="button" className="primary-button" onClick={goNext} disabled={!currentAnswer && !currentRevealed} data-testid="next-question">
                    {currentIndex === sessionQuestions.length - 1 ? '查看结果' : '下一题'}<ChevronRight size={18} />
                  </button>
                </div>
              </article>

              <details className="mobile-palette">
                <summary><ListChecks size={18} />题目导航<span>{sessionAnswered} / {sessionQuestions.length} 已答</span></summary>
                {palette}
              </details>
            </section>

            <aside className="practice-aside">
              <div className="aside-heading"><ListChecks size={18} /><h2>题目导航</h2></div>
              <p>{sessionAnswered} / {sessionQuestions.length} 已答</p>
              {palette}
              <div className="palette-legend">
                <span><i className="legend-current" />当前</span>
                <span><i className="legend-correct" />答对</span>
                <span><i className="legend-wrong" />答错</span>
              </div>
              <div className="aside-stat">
                <Target size={20} aria-hidden="true" />
                <div><span>本组正确率</span><strong>{sessionAccuracy}%</strong></div>
              </div>
            </aside>
          </main>
        )}

        {view === 'wrong' && (
          <main className="simple-page" data-testid="wrong-view">
            <div className="page-heading">
              <div><h1>错题本</h1><p>答错的题会自动收录，重新答对后自动移除</p></div>
              {wrongQuestions.length > 0 && (
                <button type="button" className="primary-button" onClick={() => beginSession(wrongQuestions, mode, `错题重练 · ${wrongQuestions.length} 题`)} data-testid="start-wrong-session">
                  <Play size={17} />开始错题重练
                </button>
              )}
            </div>
            {wrongQuestions.length === 0 ? (
              <div className="empty-state">
                <ClipboardCheck size={38} aria-hidden="true" />
                <h2>暂时没有错题</h2>
                <p>完成练习后，需要巩固的题目会出现在这里。</p>
                <button type="button" className="secondary-button" onClick={() => setView('practice')}>返回刷题</button>
              </div>
            ) : (
              <div className="wrong-list">
                {wrongQuestions.map((item) => (
                  <article className="wrong-item" key={item.number}>
                    <div className="wrong-meta">Unit {item.unit} · 原题 {item.number}<span>上次选择 {history[item.number].answer}</span></div>
                    {languageMode === 'chinese' ? (
                      <h2 className="wrong-question-zh" lang="zh-CN">{item.questionZh}</h2>
                    ) : (
                      <>
                        <h2 lang="en">{item.question}</h2>
                        {languageMode === 'bilingual' && <p className="wrong-translation" lang="zh-CN">{item.questionZh}</p>}
                      </>
                    )}
                    <details>
                      <summary>查看正确答案与解析</summary>
                      {languageMode !== 'chinese' && <p lang="en"><b>{item.answer}. {item.answerText}</b></p>}
                      {languageMode !== 'english' && <p lang="zh-CN"><b>{languageMode === 'chinese' ? `${item.answer}. ` : ''}{item.answerTextZh}</b></p>}
                      <p>{item.explanation}</p>
                    </details>
                    <button type="button" className="text-button" onClick={() => beginSession([item], mode, `错题重练 · 原题 ${item.number}`)}>练这道题<ChevronRight size={16} /></button>
                  </article>
                ))}
              </div>
            )}
          </main>
        )}

        {view === 'stats' && (
          <main className="simple-page" data-testid="stats-view">
            <div className="page-heading">
              <div><h1>学习统计</h1><p>按单元查看练习进度与掌握情况</p></div>
              <button type="button" className="icon-text-button danger-text" onClick={clearHistory}><Trash2 size={17} />清除记录</button>
            </div>
            <section className="stats-overview" aria-label="总体学习数据">
              <div><span>已练习</span><strong>{answeredCount}</strong><small>/ 59 题</small></div>
              <div><span>累计答对</span><strong>{correctCount}</strong><small>题</small></div>
              <div><span>当前正确率</span><strong>{accuracy}</strong><small>%</small></div>
              <div><span>待巩固</span><strong>{wrongCount}</strong><small>题</small></div>
            </section>
            <section className="unit-stats">
              <h2>单元掌握情况</h2>
              {bank.units.map((unit) => {
                const items = bank.questions.filter((item) => item.unit === unit.id)
                const answered = items.filter((item) => history[item.number]).length
                const correct = items.filter((item) => history[item.number]?.status === 'correct').length
                const unitAccuracy = answered ? Math.round((correct / answered) * 100) : 0
                return (
                  <div className="unit-stat-row" key={unit.id}>
                    <div className="unit-stat-title"><span>Unit {unit.id}</span><strong>{unit.zhTitle}</strong><small>{answered} / {items.length} 已练</small></div>
                    <div className="unit-stat-bar">
                      <div className="progress-track" role="progressbar" aria-label={`${unit.zhTitle}练习进度`} aria-valuenow={answered} aria-valuemax={items.length}><span style={{ transform: `scaleX(${answered / items.length})` }} /></div>
                      <span>{unitAccuracy}% 正确</span>
                    </div>
                    <button type="button" className="text-button" onClick={() => handleFilter(unit.id)}>练习本单元<ChevronRight size={16} /></button>
                  </div>
                )
              })}
            </section>
          </main>
        )}

        {view === 'result' && (
          <main className="result-page" data-testid="result-view">
            <Trophy size={44} aria-hidden="true" />
            <p className="result-label">本组练习完成</p>
            <h1>{sessionAccuracy}<span>%</span></h1>
            <p className="result-summary">{sessionLabel} · 共 {sessionQuestions.length} 题，答对 {sessionCorrect} 题</p>
            <div className="result-progress progress-track" role="progressbar" aria-label="本组正确率" aria-valuenow={sessionAccuracy} aria-valuemax={100}><span style={{ transform: `scaleX(${sessionAccuracy / 100})` }} /></div>
            <div className="result-actions">
              <button type="button" className="primary-button" onClick={() => beginSession(sessionQuestions, mode, sessionLabel)}><RotateCcw size={18} />再练一组</button>
              <button type="button" className="secondary-button" onClick={() => setView('wrong')}>查看错题本</button>
            </div>
            <button type="button" className="text-button" onClick={() => setView('practice')}>返回本组题目</button>
          </main>
        )}
      </div>
    </div>
  )
}
