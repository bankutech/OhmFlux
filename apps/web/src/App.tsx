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

export function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/workspace" element={<WorkspacePage />} />
          <Route path="/workbench/:projectId" element={<WorkbenchPage />} />
          <Route path="/runs/:runId" element={<RunPage />} />
          <Route path="/benchmarks" element={<BenchmarksPage />} />
          <Route path="/models" element={<ModelsPage />} />
          <Route path="/docs" element={<DocsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<HomePage />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}

export default App;
