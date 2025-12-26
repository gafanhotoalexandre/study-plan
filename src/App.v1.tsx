import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { studyPlan } from './utils/studyPlan'
import {
	BookOpen,
	Target,
	CheckCircle,
	Circle,
	ChevronLeft,
	ChevronRight,
	LogOut,
	Play,
	Pause,
	RefreshCw,
	Bell,
	Link as LinkIcon,
	FileText,
	Book,
	Shield,
	Globe,
	Coffee,
} from 'lucide-react'

type PomodoroMode = 'focus' | 'break' | 'longBreak'

// Configurações do Pomodoro (fora do componente para não recriar)
const POMODORO_TIMES = {
	focus: 25 * 60,
	break: 5 * 60,
	longBreak: 15 * 60,
}

export function App() {
	// Estados de autenticação
	const [isAuthenticated, setIsAuthenticated] = useState(() => {
		return localStorage.getItem('auth') === 'true'
	})

	// Estados de navegação
	const [currentWeekId, setCurrentWeekId] = useState('semana1')

	// Estados do Pomodoro
	const [pomodoroMode, setPomodoroMode] = useState<PomodoroMode>('focus')
	const [pomodoroTime, setPomodoroTime] = useState(25 * 60)
	const [pomodoroIsRunning, setPomodoroIsRunning] = useState(false)
	const pomodoroIntervalRef = useRef<number | undefined>(undefined)

	// Estados de progresso
	const [completedTopics, setCompletedTopics] = useState<Record<string, boolean>>(() => {
		const saved = localStorage.getItem('completedTopics')
		return saved ? JSON.parse(saved) : {}
	})

	// Estados de anotações
	const [notes, setNotes] = useState<Record<string, string>>(() => {
		const saved = localStorage.getItem('notes')
		return saved ? JSON.parse(saved) : {}
	})

	// Estados de UI
	const [expandedNotes, setExpandedNotes] = useState<string[]>([])
	const [password, setPassword] = useState('')
	const [notificationSound, setNotificationSound] = useState(true)

	// Debounce ref para auto-save de notas
	const notesDebounceRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({})

	// ============================================================
	// MEMOIZAÇÕES
	// ============================================================

	// Memoizar currentWeek (recalcula só quando currentWeekId muda)
	const currentWeek = useMemo(() => {
		return studyPlan.weeks[currentWeekId]
	}, [currentWeekId])

	// Memoizar cálculos de progresso
	const weekProgress = useMemo(() => {
		const weekTopics = currentWeek.topics
		const totalTopics = weekTopics.length
		const completedCount = weekTopics.filter(topic => {
			const topicId = `${currentWeekId}-${topic.subject}`
			return completedTopics[topicId]
		}).length

		return totalTopics > 0 ? Math.round((completedCount / totalTopics) * 100) : 0
	}, [currentWeek, currentWeekId, completedTopics])

	const overallProgress = useMemo(() => {
		const allWeeks = Object.values(studyPlan.weeks)
		const allTopics = allWeeks.flatMap(week =>
			week.topics.map(topic => `${week.weekId}-${topic.subject}`),
		)

		const completedCount = allTopics.filter(topicId => completedTopics[topicId]).length

		return allTopics.length > 0 ? Math.round((completedCount / allTopics.length) * 100) : 0
	}, [completedTopics])

	const totalStudyHours = useMemo(() => {
		return Object.values(studyPlan.weeks).reduce((total, week) => {
			return (
				total +
				week.topics.reduce((sum, topic) => {
					const topicId = `${week.weekId}-${topic.subject}`
					return completedTopics[topicId] ? sum + topic.studyHours : sum
				}, 0)
			)
		}, 0)
	}, [completedTopics])

	const completedTopicsCount = useMemo(() => {
		return Object.values(completedTopics).filter(Boolean).length
	}, [completedTopics])

	const totalTopicsCount = useMemo(() => {
		return Object.values(studyPlan.weeks).flatMap(w => w.topics).length
	}, [])

	// ============================================================
	// CALLBACKS (funções estáveis)
	// ============================================================

	const handleLogin = useCallback(() => {
		if (password === '0803') {
			localStorage.setItem('auth', 'true')
			setIsAuthenticated(true)
			setPassword('') // Limpar senha após login
		} else {
			alert('Senha incorreta. Tente novamente.')
		}
	}, [password])

	const handleLogout = useCallback(() => {
		localStorage.removeItem('auth')
		setIsAuthenticated(false)
		setPassword('')
	}, [])

	const goToPreviousWeek = useCallback(() => {
		setCurrentWeekId(prev => {
			const currentNum = parseInt(prev.replace('semana', ''))
			if (currentNum > 1) {
				return `semana${currentNum - 1}`
			}
			return prev
		})
	}, [])

	const goToNextWeek = useCallback(() => {
		setCurrentWeekId(prev => {
			const currentNum = parseInt(prev.replace('semana', ''))
			if (currentNum < studyPlan.periodoCiclo.totalSemanas) {
				return `semana${currentNum + 1}`
			}
			return prev
		})
	}, [])

	const playNotificationSound = useCallback(() => {
		try {
			const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)()
			const oscillator = audioContext.createOscillator()
			const gainNode = audioContext.createGain()

			oscillator.connect(gainNode)
			gainNode.connect(audioContext.destination)

			oscillator.frequency.value = 800
			oscillator.type = 'sine'

			gainNode.gain.setValueAtTime(0.3, audioContext.currentTime)
			gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5)

			oscillator.start(audioContext.currentTime)
			oscillator.stop(audioContext.currentTime + 0.5)
		} catch (error) {
			console.error('Erro ao tocar som:', error)
		}
	}, [])

	const handlePomodoroModeChange = useCallback((mode: PomodoroMode) => {
		setPomodoroMode(mode)
		setPomodoroTime(POMODORO_TIMES[mode])
		setPomodoroIsRunning(false)
	}, [])

	const startPomodoro = useCallback(() => {
		setPomodoroIsRunning(true)
	}, [])

	const pausePomodoro = useCallback(() => {
		setPomodoroIsRunning(false)
	}, [])

	const resetPomodoro = useCallback(() => {
		setPomodoroIsRunning(false)
		setPomodoroTime(POMODORO_TIMES[pomodoroMode])
	}, [pomodoroMode])

	const toggleTopicComplete = useCallback((topicId: string) => {
		setCompletedTopics(prev => ({
			...prev,
			[topicId]: !prev[topicId],
		}))
	}, [])

	const handleNoteChange = useCallback((topicId: string, text: string) => {
		// Atualizar estado imediatamente
		setNotes(prev => ({
			...prev,
			[topicId]: text,
		}))

		// Cancelar debounce anterior para este tópico
		if (notesDebounceRef.current[topicId]) {
			clearTimeout(notesDebounceRef.current[topicId])
		}

		// Criar novo debounce para salvar no localStorage
		notesDebounceRef.current[topicId] = setTimeout(() => {
			const currentNotes = JSON.parse(localStorage.getItem('notes') || '{}')
			currentNotes[topicId] = text
			localStorage.setItem('notes', JSON.stringify(currentNotes))
		}, 500)
	}, [])

	const toggleNoteExpansion = useCallback((topicId: string) => {
		setExpandedNotes(prev =>
			prev.includes(topicId) ? prev.filter(id => id !== topicId) : [...prev, topicId],
		)
	}, [])

	const formatTime = useCallback((seconds: number) => {
		const mins = Math.floor(seconds / 60)
		const secs = seconds % 60
		return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
	}, [])

	// ============================================================
	// EFEITOS
	// ============================================================

	// Persistir completedTopics (sem debounce - mudança imediata)
	useEffect(() => {
		localStorage.setItem('completedTopics', JSON.stringify(completedTopics))
	}, [completedTopics])

	// Efeito para o Pomodoro timer
	useEffect(() => {
		if (pomodoroIsRunning) {
			pomodoroIntervalRef.current = setInterval(() => {
				setPomodoroTime(prev => {
					if (prev <= 1) {
						// Timer acabou
						clearInterval(pomodoroIntervalRef.current)
						setPomodoroIsRunning(false)

						// Tocar som se habilitado
						if (notificationSound) {
							playNotificationSound()
						}

						// Auto-avance para o próximo modo
						const nextMode = pomodoroMode === 'focus' ? 'break' : 'focus'
						setPomodoroMode(nextMode)
						return POMODORO_TIMES[nextMode]
					}
					return prev - 1
				})
			}, 1000)
		} else {
			clearInterval(pomodoroIntervalRef.current)
		}

		return () => {
			clearInterval(pomodoroIntervalRef.current)
		}
	}, [pomodoroIsRunning, pomodoroMode, notificationSound, playNotificationSound])

	// Cleanup de debounces ao desmontar
	useEffect(() => {
		return () => {
			Object.values(notesDebounceRef.current).forEach(timeout => clearTimeout(timeout))
		}
	}, [])

	// ============================================================
	// RENDER
	// ============================================================

	// Se não autenticado, mostrar tela de login
	if (!isAuthenticated) {
		return (
			<div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
				<div className="bg-slate-900 rounded-2xl p-8 max-w-md w-full border border-slate-700">
					<div className="text-center mb-8">
						<BookOpen className="w-16 h-16 text-violet-600 mx-auto mb-4" />
						<h1 className="text-3xl font-bold text-slate-100 mb-2">StudyPlan App</h1>
						<p className="text-slate-400">Sistema de gestão de estudos</p>
					</div>

					<div className="space-y-6">
						<div>
							<label className="block text-sm font-medium text-slate-300 mb-2">
								Senha de acesso
							</label>
							<input
								type="password"
								value={password}
								onChange={e => setPassword(e.target.value)}
								onKeyDown={e => e.key === 'Enter' && handleLogin()}
								className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-600 focus:border-transparent"
								placeholder="Digite a senha"
							/>
							<p className="text-xs text-slate-500 mt-2">Dica: A senha está no briefing</p>
						</div>

						<button
							onClick={handleLogin}
							className="w-full bg-violet-600 hover:bg-violet-700 text-white font-semibold py-3 px-4 rounded-lg transition-colors duration-200 flex items-center justify-center gap-2"
						>
							<BookOpen size={20} />
							Entrar no App
						</button>
					</div>
				</div>
			</div>
		)
	}

	// Interface principal após autenticação
	return (
		<div className="min-h-screen bg-slate-950 text-slate-100">
			{/* Header */}
			<header className="sticky top-0 z-50 bg-slate-900/95 backdrop-blur-sm border-b border-slate-700">
				<div className="max-w-7xl mx-auto px-4 py-4">
					<div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
						<div className="flex items-center gap-3">
							<BookOpen className="w-8 h-8 text-violet-600" />
							<div>
								<h1 className="text-xl font-bold">StudyPlan</h1>
								<p className="text-sm text-slate-400">Gestão de Estudos</p>
							</div>
						</div>

						<div className="flex items-center gap-6">
							{/* Navegação de semanas */}
							<div className="flex items-center gap-3">
								<button
									onClick={goToPreviousWeek}
									disabled={currentWeekId === 'semana1'}
									className="p-2 rounded-lg hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
								>
									<ChevronLeft size={20} />
								</button>

								<div className="text-center min-w-[180px]">
									<div className="font-semibold">
										Semana {currentWeek.weekNumber}/{studyPlan.periodoCiclo.totalSemanas}
									</div>
									<div className="text-sm text-slate-400">{currentWeek.period}</div>
								</div>

								<button
									onClick={goToNextWeek}
									disabled={currentWeekId === `semana${studyPlan.periodoCiclo.totalSemanas}`}
									className="p-2 rounded-lg hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
								>
									<ChevronRight size={20} />
								</button>
							</div>

							{/* Info concurso */}
							<div className="hidden md:block">
								<div className="bg-slate-800 px-4 py-2 rounded-lg border border-slate-700">
									<div className="font-medium text-sm">{studyPlan.concursoInfo.institution}</div>
									<div className="text-xs text-slate-400">{studyPlan.concursoInfo.dataProva}</div>
								</div>
							</div>

							{/* Logout */}
							<button
								onClick={handleLogout}
								className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 transition-colors"
							>
								<LogOut size={18} />
								<span className="hidden sm:inline">Sair</span>
							</button>
						</div>
					</div>
				</div>
			</header>

			{/* Main Content */}
			<main className="max-w-7xl mx-auto px-4 py-8">
				<div className="flex flex-col lg:flex-row gap-8">
					{/* Coluna Principal (2/3) */}
					<div className="lg:w-2/3">
						{/* Week Header */}
						<div className="bg-slate-900 rounded-2xl p-6 mb-8 border border-slate-700">
							<div className="flex flex-col md:flex-row md:items-start justify-between gap-4 mb-6">
								<div>
									<h2 className="text-2xl font-bold mb-2">
										Semana {currentWeek.weekNumber}: {currentWeek.title}
									</h2>
									<div className="flex flex-wrap items-center gap-2 text-slate-400">
										<span>{currentWeek.period}</span>
										<span>•</span>
										<span>
											Semana {currentWeek.weekNumber} de {studyPlan.periodoCiclo.totalSemanas}
										</span>
									</div>
								</div>
								<div className="bg-violet-600/20 text-violet-400 px-4 py-2 rounded-lg border border-violet-600/30">
									<span className="font-semibold">{weekProgress}%</span> concluído
								</div>
							</div>

							<div className="space-y-4">
								<div className="flex items-start gap-3">
									<Target className="w-5 h-5 text-violet-500 mt-0.5" />
									<div>
										<h3 className="font-semibold text-violet-400 mb-1">🎯 Objetivo da Semana</h3>
										<p className="text-slate-300">{currentWeek.objective}</p>
									</div>
								</div>
							</div>
						</div>

						{/* Distribution Chart */}
						<div className="bg-slate-900 rounded-2xl p-6 mb-8 border border-slate-700">
							<h3 className="text-xl font-semibold mb-4">Distribuição de Horas</h3>
							<div className="space-y-3">
								{Object.entries(currentWeek.distribution).map(([subject, percentage]) => (
									<div key={subject} className="space-y-2">
										<div className="flex justify-between text-sm">
											<span className="text-slate-300">{subject}</span>
											<span className="text-slate-400">{percentage}%</span>
										</div>
										<div className="h-2 bg-slate-800 rounded-full overflow-hidden">
											<div
												className="h-full bg-violet-600 rounded-full transition-all duration-500"
												style={{ width: `${percentage}%` }}
											/>
										</div>
									</div>
								))}
							</div>
						</div>

						{/* Topics List */}
						<div className="space-y-6">
							{currentWeek.topics.map((topic, index) => {
								const topicId = `${currentWeekId}-${topic.subject}`
								const isCompleted = completedTopics[topicId] || false
								const note = notes[topicId] || ''
								const isNotesExpanded = expandedNotes.includes(topicId)

								return (
									<div
										key={topicId}
										className="bg-slate-900 rounded-2xl border border-slate-700 overflow-hidden"
									>
										<div className="p-6">
											{/* Cabeçalho do tópico */}
											<div className="flex items-start justify-between mb-4">
												<div className="flex items-start gap-3">
													<button onClick={() => toggleTopicComplete(topicId)} className="mt-1">
														{isCompleted ? (
															<CheckCircle className="w-6 h-6 text-emerald-600" />
														) : (
															<Circle className="w-6 h-6 text-slate-600" />
														)}
													</button>
													<div>
														<h3 className="text-lg font-semibold">{topic.subject}</h3>
														<p className="text-slate-400">
															{topic.studyHours}h de estudo • {topic.mainTopics.length} tópicos
														</p>
													</div>
												</div>
											</div>

											{/* Tópicos principais */}
											<div className="ml-9 mb-6">
												<ul className="space-y-2">
													{topic.mainTopics.map((mainTopic, idx) => (
														<li key={idx} className="flex items-start gap-2">
															<span className="text-slate-500 mt-1">•</span>
															<span className="text-slate-300">{mainTopic}</span>
														</li>
													))}
												</ul>
											</div>

											{/* Recursos e atividades */}
											<div className="ml-9 space-y-4">
												<div>
													<h4 className="font-medium text-slate-400 mb-2 flex items-center gap-2">
														<Book size={16} />
														Recursos:
													</h4>
													<div className="flex flex-wrap gap-2">
														{topic.resources.map((resource, idx) => (
															<span
																key={idx}
																className="px-3 py-1 bg-slate-800 rounded-lg text-sm text-slate-300"
															>
																{resource}
															</span>
														))}
													</div>
												</div>

												<div>
													<h4 className="font-medium text-slate-400 mb-2 flex items-center gap-2">
														<FileText size={16} />
														Atividades práticas:
													</h4>
													<div className="space-y-1">
														{topic.practiceActivities.map((activity, idx) => (
															<p key={idx} className="text-slate-300 text-sm">
																• {activity}
															</p>
														))}
													</div>
												</div>
											</div>

											{/* Anotações */}
											<div className="ml-9 mt-6">
												<button
													onClick={() => toggleNoteExpansion(topicId)}
													className="flex items-center gap-2 text-violet-500 hover:text-violet-400 transition-colors"
												>
													<FileText size={16} />
													{isNotesExpanded ? 'Ocultar anotações' : 'Mostrar anotações'}
												</button>

												{isNotesExpanded && (
													<div className="mt-3">
														<textarea
															value={note}
															onChange={e => handleNoteChange(topicId, e.target.value)}
															placeholder="Digite suas anotações aqui..."
															className="w-full h-32 px-4 py-3 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-600 focus:border-transparent resize-none"
														/>
														<p className="text-xs text-slate-500 mt-1">
															As anotações são salvas automaticamente
														</p>
													</div>
												)}
											</div>
										</div>
									</div>
								)
							})}
						</div>

						{/* Metas e Critérios */}
						<div className="grid md:grid-cols-2 gap-6 mt-8">
							<div className="bg-slate-900 rounded-2xl p-6 border border-slate-700">
								<h3 className="text-xl font-semibold mb-4 flex items-center gap-2">
									<Target size={20} />
									Metas da Semana
								</h3>
								<ul className="space-y-3">
									{currentWeek.weeklyGoals.map((goal, index) => (
										<li key={index} className="flex items-start gap-2">
											<span className="text-violet-500 mt-1">•</span>
											<span className="text-slate-300">{goal}</span>
										</li>
									))}
								</ul>
							</div>

							<div className="bg-slate-900 rounded-2xl p-6 border border-slate-700">
								<h3 className="text-xl font-semibold mb-4 flex items-center gap-2">
									<CheckCircle size={20} />
									Critérios Mínimos
								</h3>
								<ul className="space-y-3">
									{currentWeek.minimumCompletionCriteria.map((criteria, index) => (
										<li key={index} className="flex items-start gap-2">
											<span className="text-emerald-500 mt-1">•</span>
											<span className="text-slate-300">{criteria}</span>
										</li>
									))}
								</ul>
							</div>
						</div>
					</div>

					{/* Aside (1/3) */}
					<div className="lg:w-1/3">
						<div className="lg:sticky lg:top-24 space-y-8">
							{/* Pomodoro Timer */}
							<div className="bg-slate-900 rounded-2xl p-6 border border-slate-700">
								{/* Anel de progresso */}
								<div className="relative w-64 h-64 mx-auto mb-8">
									<div className="absolute inset-0 flex items-center justify-center">
										<div className="text-center">
											<div className="text-5xl font-bold tabular-nums mb-2">
												{formatTime(pomodoroTime)}
											</div>
											<div
												className={`text-lg font-semibold ${
													pomodoroMode === 'focus' ? 'text-violet-500' : 'text-emerald-500'
												}`}
											>
												{pomodoroMode === 'focus'
													? '🎯 Modo Foco'
													: pomodoroMode === 'break'
													? '☕ Pausa Curta'
													: '🌿 Pausa Longa'}
											</div>
										</div>
									</div>

									{/* Anel SVG */}
									<svg className="w-full h-full transform -rotate-90">
										<circle
											cx="128"
											cy="128"
											r="120"
											stroke="currentColor"
											strokeWidth="8"
											fill="none"
											className="text-slate-800"
										/>
										<circle
											cx="128"
											cy="128"
											r="120"
											stroke="currentColor"
											strokeWidth="8"
											fill="none"
											className={pomodoroMode === 'focus' ? 'text-violet-600' : 'text-emerald-600'}
											strokeDasharray={2 * Math.PI * 120}
											strokeDashoffset={
												2 * Math.PI * 120 * (1 - pomodoroTime / POMODORO_TIMES[pomodoroMode])
											}
											strokeLinecap="round"
										/>
									</svg>
								</div>

								{/* Controles */}
								<div className="flex justify-center gap-3 mb-6">
									<button
										onClick={startPomodoro}
										disabled={pomodoroIsRunning}
										className="flex-1 bg-violet-600 hover:bg-violet-700 text-white font-semibold py-3 px-4 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
									>
										<Play size={18} />
										Iniciar
									</button>
									<button
										onClick={pausePomodoro}
										disabled={!pomodoroIsRunning}
										className="flex-1 bg-amber-600 hover:bg-amber-700 text-white font-semibold py-3 px-4 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
									>
										<Pause size={18} />
										Pausar
									</button>
									<button
										onClick={resetPomodoro}
										className="flex-1 bg-red-600 hover:bg-red-700 text-white font-semibold py-3 px-4 rounded-lg transition-colors flex items-center justify-center gap-2"
									>
										<RefreshCw size={18} />
										Reset
									</button>
								</div>

								{/* Modos */}
								<div className="grid grid-cols-3 gap-2 mb-6">
									{(['focus', 'break', 'longBreak'] as PomodoroMode[]).map(mode => (
										<button
											key={mode}
											onClick={() => handlePomodoroModeChange(mode)}
											className={`py-2 rounded-lg border transition-colors ${
												pomodoroMode === mode
													? 'bg-violet-600 border-violet-600 text-white'
													: 'bg-slate-800 border-slate-700 text-slate-400 hover:bg-slate-700'
											}`}
										>
											{mode === 'focus' ? 'Foco' : mode === 'break' ? 'Pausa' : 'Longa'}
										</button>
									))}
								</div>

								{/* Configurações */}
								<div className="flex items-center justify-between">
									<button
										onClick={() => setNotificationSound(!notificationSound)}
										className="flex items-center gap-2 text-slate-400 hover:text-slate-300 transition-colors"
									>
										<Bell size={18} />
										{notificationSound ? 'Som ligado' : 'Som desligado'}
									</button>
									<div className="text-sm text-slate-500">
										{POMODORO_TIMES[pomodoroMode] / 60} min
									</div>
								</div>
							</div>

							{/* Progress Stats */}
							<div className="bg-slate-900 rounded-2xl p-6 border border-slate-700">
								<h3 className="text-xl font-semibold mb-6">Progresso Geral</h3>

								<div className="space-y-6">
									<div>
										<div className="flex justify-between text-sm mb-2">
											<span className="text-slate-300">Semana Atual</span>
											<span className="text-slate-400">{weekProgress}%</span>
										</div>
										<div className="h-2 bg-slate-800 rounded-full overflow-hidden">
											<div
												className="h-full bg-violet-600 rounded-full transition-all duration-500"
												style={{ width: `${weekProgress}%` }}
											/>
										</div>
									</div>

									<div>
										<div className="flex justify-between text-sm mb-2">
											<span className="text-slate-300">Progresso Total</span>
											<span className="text-slate-400">{overallProgress}%</span>
										</div>
										<div className="h-2 bg-slate-800 rounded-full overflow-hidden">
											<div
												className="h-full bg-emerald-600 rounded-full transition-all duration-500"
												style={{ width: `${overallProgress}%` }}
											/>
										</div>
									</div>

									<div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-800">
										<div className="text-center">
											<div className="text-2xl font-bold text-emerald-500">
												{completedTopicsCount}
											</div>
											<div className="text-sm text-slate-400">Completos</div>
										</div>
										<div className="text-center">
											<div className="text-2xl font-bold text-violet-500">
												{totalTopicsCount - completedTopicsCount}
											</div>
											<div className="text-sm text-slate-400">Em andamento</div>
										</div>
										<div className="text-center">
											<div className="text-2xl font-bold text-amber-500">{totalStudyHours}</div>
											<div className="text-sm text-slate-400">Horas</div>
										</div>
									</div>
								</div>
							</div>

							{/* Quick Links */}
							<div className="bg-slate-900 rounded-2xl p-6 border border-slate-700">
								<h3 className="text-xl font-semibold mb-6 flex items-center gap-2">
									<LinkIcon size={20} />
									Links Úteis
								</h3>

								<div className="space-y-3">
									{[
										{
											name: 'QConcursos',
											icon: Globe,
											color: 'text-blue-500',
											url: 'https://www.qconcursos.com',
										},
										{
											name: 'Planalto.gov.br',
											icon: Shield,
											color: 'text-green-500',
											url: 'https://www.planalto.gov.br',
										},
										{
											name: 'Spring.io',
											icon: Coffee,
											color: 'text-emerald-500',
											url: 'https://spring.io',
										},
										{
											name: 'Baeldung',
											icon: Book,
											color: 'text-amber-500',
											url: 'https://www.baeldung.com',
										},
									].map((link, index) => (
										<a
											key={index}
											href={link.url}
											target="_blank"
											rel="noopener noreferrer"
											className="flex items-center gap-3 p-3 rounded-lg bg-slate-800 hover:bg-slate-700 transition-colors group"
										>
											<div className={`${link.color}`}>
												<link.icon size={20} />
											</div>
											<span className="text-slate-300 group-hover:text-slate-100">{link.name}</span>
										</a>
									))}
								</div>
							</div>
						</div>
					</div>
				</div>
			</main>

			{/* Footer */}
			<footer className="border-t border-slate-800 bg-slate-900/50">
				<div className="max-w-7xl mx-auto px-4 py-6">
					<div className="flex flex-col md:flex-row justify-between items-center gap-4">
						<div className="text-slate-500 text-sm">
							© 2024 StudyPlan App • {studyPlan.concursoInfo.edital}
						</div>
						<div className="text-slate-500 text-sm">
							<span className="text-violet-500">{studyPlan.concursoInfo.cargo}</span> •
							{studyPlan.concursoInfo.vagas} vagas • Prova: {studyPlan.concursoInfo.dataProva}
						</div>
					</div>
				</div>
			</footer>
		</div>
	)
}
