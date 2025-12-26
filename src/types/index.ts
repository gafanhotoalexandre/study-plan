export type WeeklyStudyPlan = {
	weekId: string
	title: string
	period: string
	weekNumber: number
	objective: string
	distribution: {
		'Conhecimentos Específicos': number
		Legislação: number
		Português: number
		Revisão?: number
	}
	topics: {
		subject: 'Conhecimentos Específicos' | 'Legislação' | 'Português' | 'Revisão Geral'
		mainTopics: string[]
		studyHours: number
		resources: string[]
		practiceActivities: string[]
	}[]
	weeklyGoals: string[]
	minimumCompletionCriteria: string[]
}

export type StudyPlanStructure = {
	concursoInfo: {
		edital: string
		institution: string
		cargo: string
		vagas: number
		dataProva: string
		composicaoProva: {
			portugues: { questoes: number; pontosPorQuestao: number; minimoAcerto: number }
			legislacao: { questoes: number; pontosPorQuestao: number; minimoAcerto: number }
			conhecimentosEspecificos: { questoes: number; pontosPorQuestao: number; minimoAcerto: number }
		}
	}
	periodoCiclo: {
		inicio: string
		fim: string
		totalSemanas: number
	}
	weeks: Record<string, WeeklyStudyPlan>
}
