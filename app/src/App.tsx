import { useState, useEffect } from 'react'
import PCOSChatbot from './pcos_chatbot_stage1'
import DifferentialTool from './DifferentialTool'

function App() {
  const [activeTab, setActiveTab] = useState('assessment')

  useEffect(() => {
    // Listen for custom event to switch to differential tab
    const handleSwitchToDifferential = () => {
      setActiveTab('differential')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }

    window.addEventListener('switchToDifferential', handleSwitchToDifferential)
    
    return () => {
      window.removeEventListener('switchToDifferential', handleSwitchToDifferential)
    }
  }, [])

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(160deg, #fff1f2 0%, #fdf8f5 40%, #f5f0ff 100%)' }}>
      {/* Tab Navigation */}
      <div style={{
        background: 'rgba(255,255,255,0.95)',
        borderBottom: '1px solid rgba(244,63,94,0.12)',
        padding: '0 24px',
        display: 'flex',
        gap: '8px',
        position: 'sticky',
        top: 0,
        zIndex: 1000,
        backdropFilter: 'blur(16px)'
      }}>
        <button
          onClick={() => setActiveTab('assessment')}
          style={{
            padding: '16px 24px',
            border: 'none',
            background: 'none',
            borderBottom: activeTab === 'assessment' ? '3px solid #f43f5e' : '3px solid transparent',
            color: activeTab === 'assessment' ? '#f43f5e' : '#6b6b6b',
            fontWeight: activeTab === 'assessment' ? '600' : '500',
            fontSize: '14px',
            cursor: 'pointer',
            transition: 'all 0.2s',
            fontFamily: "'DM Sans', sans-serif"
          }}
        >
          📋 PCOS Assessment
        </button>
        <button
          onClick={() => setActiveTab('differential')}
          style={{
            padding: '16px 24px',
            border: 'none',
            background: 'none',
            borderBottom: activeTab === 'differential' ? '3px solid #f43f5e' : '3px solid transparent',
            color: activeTab === 'differential' ? '#f43f5e' : '#6b6b6b',
            fontWeight: activeTab === 'differential' ? '600' : '500',
            fontSize: '14px',
            cursor: 'pointer',
            transition: 'all 0.2s',
            fontFamily: "'DM Sans', sans-serif"
          }}
        >
          🔬 Differential Diagnosis
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'assessment' && <PCOSChatbot />}
      {activeTab === 'differential' && <DifferentialTool />}
    </div>
  )
}

export default App
