import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { WorkspacePage } from './pages/WorkspacePage';
import { WorkbenchPage } from './pages/WorkbenchPage';
import { RunPage } from './pages/RunPage';
import { BenchmarksPage } from './pages/BenchmarksPage';
import { ModelsPage } from './pages/ModelsPage';
import { DocsPage } from './pages/DocsPage';
import { SettingsPage } from './pages/SettingsPage';
import { publicDemo } from './lib/api';
import { PublicEvidencePage, PublicLocalSetupPage } from './pages/PublicEvidencePage';
import { MotionProvider } from './hooks/useMotionPreference';

export function App() {
  return (
    <MotionProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/workspace" element={publicDemo ? <PublicEvidencePage /> : <WorkspacePage />} />
            <Route path="/workbench/:projectId" element={publicDemo ? <PublicLocalSetupPage /> : <WorkbenchPage />} />
            <Route path="/runs/:runId" element={publicDemo ? <PublicEvidencePage /> : <RunPage />} />
            <Route path="/benchmarks" element={<BenchmarksPage />} />
            <Route path="/models" element={<ModelsPage />} />
            <Route path="/docs" element={<DocsPage />} />
            <Route path="/settings" element={publicDemo ? <PublicLocalSetupPage /> : <SettingsPage />} />
            <Route path="*" element={<HomePage />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </MotionProvider>
  );
}

export default App;
