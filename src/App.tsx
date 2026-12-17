import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { Loading } from './components/ui'
import { useSettings } from './hooks'
import { ActivitiesPage } from './features/activities/ActivitiesPage'
import { DataPage } from './features/data/DataPage'
import { Dashboard } from './features/dashboard/Dashboard'
import { LearningPage } from './features/learning/LearningPage'
import { ReportsPage } from './features/reports/ReportsPage'
import { ReviewsPage } from './features/reviews/ReviewsPage'
import { SearchPage } from './features/search/SearchPage'
import { PrivacyPage } from './features/setup/PrivacyPage'
import { SettingsPage, Wizard } from './features/setup/SettingsPage'
import { TasksPage } from './features/tasks/TasksPage'

export function App() {
  const settings = useSettings()
  if (!settings) return <Loading />
  return (
    <HashRouter>
      <Routes>
        {!settings.setupDone ? (
          <Route path="*" element={<Wizard />} />
        ) : (
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="aktivitas" element={<ActivitiesPage />} />
            <Route path="tugas" element={<TasksPage />} />
            <Route path="belajar" element={<LearningPage />} />
            <Route path="review" element={<ReviewsPage />} />
            <Route path="cari" element={<SearchPage />} />
            <Route path="laporan" element={<ReportsPage />} />
            <Route path="data" element={<DataPage />} />
            <Route path="pengaturan" element={<SettingsPage />} />
            <Route path="privasi" element={<PrivacyPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        )}
      </Routes>
    </HashRouter>
  )
}
