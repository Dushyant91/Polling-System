import React, { useEffect, useState, useRef } from 'react';
import { io } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:4000';
const socket = io(SOCKET_URL, { transports: ['websocket'] });

// --- Role Selection Component ---
function RoleSelection({ onSelectRole }) {
  const [selectedRole, setSelectedRole] = useState('student');
  return (
    <div className="centered-container">
      <div className="brand-tag">✨ Intervue Poll</div>
      <h1 className="welcome-header">Welcome to the Live Polling System</h1>
      <p className="welcome-subheader">Please select the role that best describes you to begin using the live polling system.</p>
      <div className="role-selection">
        <div className={`role-card ${selectedRole === 'student' ? 'selected' : ''}`} onClick={() => setSelectedRole('student')}>
          <h3>I'm a Student</h3>
          <p>Join a live session, answer questions, and see results in real-time.</p>
        </div>
        <div className={`role-card ${selectedRole === 'teacher' ? 'selected' : ''}`} onClick={() => setSelectedRole('teacher')}>
          <h3>I'm a Teacher</h3>
          <p>Create and manage polls, view live results, and engage with participants.</p>
        </div>
      </div>
      <button className="btn btn-primary" onClick={() => onSelectRole(selectedRole)}>Continue</button>
    </div>
  );
}

// --- Teacher View Component ---
function TeacherView({ onSwitch }) {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState([{ text: '' }, { text: '' }]);
  const [correctOptionIndex, setCorrectOptionIndex] = useState(-1);
  const [timeLimit, setTimeLimit] = useState(60);
  const [livePoll, setLivePoll] = useState(null);
  const [results, setResults] = useState({});
  const [pollHistory, setPollHistory] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [expandedVoters, setExpandedVoters] = useState(null);

  // FIX: Use a ref to hold a stable reference to the current poll for event listeners.
  const livePollRef = useRef(livePoll);
  useEffect(() => {
    livePollRef.current = livePoll;
  });

  const totalVotes = Object.values(results).reduce((sum, data) => sum + (data.count || 0), 0);

  useEffect(() => {
    const handlePollStarted = (data) => { setLivePoll(data.currentPoll); setResults({}); };
    const handlePollResults = (data) => setResults(data.results);
    const handlePollEnded = (data) => {
      setResults(data.results);
      // FIX: Use the ref here to guarantee access to the latest poll data.
      if (livePollRef.current) {
        setPollHistory(prev => [...prev, { question: livePollRef.current.question, options: livePollRef.current.options, results: data.results }]);
      }
      setTimeout(() => setLivePoll(null), 5000);
    };
    socket.on('poll:started', handlePollStarted);
    socket.on('poll:results', handlePollResults);
    socket.on('poll:ended', handlePollEnded);
    return () => {
      socket.off('poll:started', handlePollStarted);
      socket.off('poll:results', handlePollResults);
      socket.off('poll:ended', handlePollEnded);
    };
  }, []); // FIX: Empty dependency array ensures listeners are set up only once.

  const handleAddOption = () => { if (options.length < 10) setOptions([...options, { text: '' }]); };
  const handleOptionChange = (index, value) => { const newOptions = [...options]; newOptions[index].text = value; setOptions(newOptions); };
  const createPoll = () => {
    const validOptions = options.map(o => o.text.trim()).filter(Boolean);
    if (!question.trim() || validOptions.length < 2) return alert('Please provide a question and at least two options.');
    const correctAnswer = correctOptionIndex !== -1 ? validOptions[correctOptionIndex] : null;
    socket.emit('teacher:createPoll', { question, options: validOptions, timeLimit: Number(timeLimit), correctAnswer });
  };
  const endPoll = () => socket.emit('teacher:endPoll');

  if (showHistory) {
    return (
      <div className="main-container">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1 className="page-title">Poll History</h1>
          <button className="btn btn-secondary" onClick={() => setShowHistory(false)}>Back to Dashboard</button>
        </div>
        {pollHistory.length === 0 ? <p>No polls have been completed yet.</p> : (
          pollHistory.map((poll, pollIndex) => {
            const totalHistoryVotes = Object.values(poll.results).reduce((s, data) => s + (data.count || 0), 0);
            return (
              <div key={pollIndex} className="history-item">
                <h3>Question {pollIndex + 1}: {poll.question}</h3>
                <div className="poll-card">
                  <div className="poll-options">
                    {poll.options.map((opt, optIndex) => {
                      const resultData = poll.results[opt] || { count: 0, voters: [] };
                      const percentage = totalHistoryVotes > 0 ? ((resultData.count / totalHistoryVotes) * 100).toFixed(0) : 0;
                      const isExpanded = expandedVoters?.pollIndex === pollIndex && expandedVoters?.opt === opt;
                      return (
                        <React.Fragment key={optIndex}>
                          <div className="poll-option" style={{ cursor: 'pointer' }} onClick={() => setExpandedVoters(isExpanded ? null : { pollIndex, opt })}>
                            <div className="progress-bar" style={{ width: `${percentage}%` }}></div>
                            <div className="option-content">
                              <div className="option-label"><span className="option-number-circle">{optIndex + 1}</span><span>{opt}</span></div>
                              <span className="option-percentage">{percentage}%</span>
                            </div>
                          </div>
                          {isExpanded && (
                            <div style={{ padding: '10px 15px', background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '8px', marginTop: '5px' }}>
                              <strong>Voters ({resultData.voters.length}):</strong>
                              {resultData.voters.length > 0 ? (
                                <ul style={{ listStyle: 'disc', paddingLeft: '20px', margin: '5px 0 0' }}>{resultData.voters.map((voter, vIndex) => <li key={vIndex}>{voter}</li>)}</ul>
                              ) : <p style={{ margin: '5px 0 0' }}>No voters for this option.</p>}
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    );
  }

  if (livePoll) {
    return (
      <div className="main-container">
        <div className="poll-container">
          <div className="poll-card">
            <div className="poll-question">{livePoll.question}</div>
            <div className="poll-options">
              {livePoll.options.map((opt, i) => {
                const resultData = results[opt] || { count: 0 };
                const percentage = totalVotes > 0 ? ((resultData.count / totalVotes) * 100).toFixed(0) : 0;
                return (
                  <div key={i} className="poll-option">
                    <div className="progress-bar" style={{ width: `${percentage}%` }}></div>
                    <div className="option-content">
                      <div className="option-label"><span className="option-number-circle">{i + 1}</span><span>{opt}</span></div>
                      <span className="option-percentage">{percentage}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: '20px' }}><button className="btn btn-primary" onClick={endPoll}>End Poll</button></div>
        </div>
      </div>
    );
  }

  return (
    <div className="main-container">
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '20px', gap: '10px' }}>
        <button className="btn btn-secondary" onClick={() => setShowHistory(true)}>View Poll History</button>
        <button onClick={() => onSwitch('student')} className="btn btn-secondary">Switch to Student View</button>
      </div>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1 className="welcome-header" style={{ fontSize: '28px' }}>Let's Get Started</h1>
          <select value={timeLimit} onChange={e => setTimeLimit(Number(e.target.value))} style={{ padding: '8px', borderRadius: 'var(--border-radius-md)' }}>
            <option value={15}>15 seconds</option><option value={30}>30 seconds</option><option value={60}>60 seconds</option><option value={120}>2 minutes</option>
          </select>
        </div>
        <div className="form-group">
          <label>Enter your question</label>
          <textarea value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="E.g., Which planet is known as the Red Planet?" />
        </div>
        <div className="form-group">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><label>Edit Options</label><label>Is it Correct?</label></div>
          <div className="options-editor">
            {options.map((opt, index) => (
              <div key={index} className="option-input" style={{ gap: '5px' }}>
                <span className="option-number">{index + 1}</span>
                <input type="text" value={opt.text} onChange={(e) => handleOptionChange(index, e.target.value)} placeholder={`Option ${index + 1}`} />
                <input type="radio" name="correct-option" checked={correctOptionIndex === index} onChange={() => setCorrectOptionIndex(index)} style={{ marginLeft: '20px', transform: 'scale(1.2)' }} />
              </div>
            ))}
          </div>
          <button className="btn btn-secondary" onClick={handleAddOption} style={{ marginTop: '10px' }}>+ Add More option</button>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '30px' }}><button onClick={createPoll} className="btn btn-primary">Ask Question</button></div>
      </div>
    </div>
  );
}

// --- Student View Component ---
function StudentView({ onSwitch }) {
  const [name, setName] = useState(sessionStorage.getItem('poll_name') || '');
  const [joined, setJoined] = useState(!!sessionStorage.getItem('poll_name'));
  const [currentPoll, setCurrentPoll] = useState(null);
  const [selected, setSelected] = useState('');
  const [timeLeft, setTimeLeft] = useState(null);
  const timerRef = useRef(null);

  function startTimer(duration) {
    stopTimer();
    if (!duration) return;
    setTimeLeft(duration);
    timerRef.current = setInterval(() => { setTimeLeft(prev => { if (prev <= 1) { stopTimer(); return 0; } return prev - 1; }); }, 1000);
  }
  function stopTimer() { if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; } }

  useEffect(() => {
    // FIX: Only attempt to join if the name from session storage is not just whitespace.
    if (name && name.trim()) socket.emit('student:join', { name });
    
    const handleJoined = () => setJoined(true);
    const handlePollUpdate = (data) => { setCurrentPoll(data.currentPoll); if (data.currentPoll) startTimer(data.currentPoll.timeLimit); };
    const handlePollStarted = (data) => { setCurrentPoll(data.currentPoll); startTimer(data.currentPoll.timeLimit); };
    const handlePollEnded = () => { setCurrentPoll(null); stopTimer(); };
    socket.on('joined', handleJoined);
    socket.on('poll:update', handlePollUpdate);
    socket.on('poll:started', handlePollStarted);
    socket.on('poll:ended', handlePollEnded);
    return () => {
      socket.off('joined', handleJoined);
      socket.off('poll:update', handlePollUpdate);
      socket.off('poll:started', handlePollEnded);
      stopTimer();
    };
  }, [name]);

  const join = () => {
    // FIX: Trim the name before validation and before saving/emitting.
    const trimmedName = name.trim();
    if (!trimmedName) return alert('Please enter your name');
    sessionStorage.setItem('poll_name', trimmedName);
    socket.emit('student:join', { name: trimmedName });
  };
  const submit = () => {
    if (!selected) return alert('Please choose an option');
    socket.emit('student:answer', { option: selected });
    alert('Your answer has been submitted!');
  };

  if (!joined) {
    return (
      <div className="centered-container">
        <div className="card" style={{ width: '400px' }}>
          <h1 style={{ textAlign: 'center', marginBottom: '20px' }}>Join Session</h1>
          <div className="form-group"><label>Enter your name</label><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your Name" /></div>
          <button onClick={join} className="btn btn-primary" style={{ width: '100%' }}>Join</button>
        </div>
      </div>
    );
  }

  return (
    <div className="main-container">
      <div className="poll-container">
        {currentPoll ? (
          <div className="poll-card">
            <div className="poll-question" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>{currentPoll.question}</span>
              {timeLeft !== null && <span style={{ fontSize: '16px', fontWeight: '500' }}>Time Left: {timeLeft}s</span>}
            </div>
            <div className="poll-options">
              {currentPoll.options.map((opt, i) => (
                <label key={i} className={`poll-option ${selected === opt ? 'selected' : ''}`} onClick={() => setSelected(opt)} style={{ cursor: 'pointer' }}>
                  <div className="option-content">
                    <div className="option-label"><span className="option-number-circle">{i + 1}</span><span>{opt}</span></div>
                  </div>
                </label>
              ))}
            </div>
          </div>
        ) : (
          <div className="card" style={{ textAlign: 'center' }}>
            <h2>Waiting for the next poll...</h2><p>The teacher has not started a poll yet. Please wait.</p>
          </div>
        )}
        {currentPoll && (
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: '20px', gap: '10px' }}>
            <button onClick={submit} className="btn btn-primary">Submit Answer</button>
            <button onClick={() => onSwitch('teacher')} className="btn btn-secondary">Switch to Teacher View</button>
          </div>
        )}
      </div>
    </div>
  );
}

// --- Main App Component ---
export default function App() {
  const [mode, setMode] = useState(sessionStorage.getItem('user_role') || null);
  const handleRoleSelection = (role) => { sessionStorage.setItem('user_role', role); setMode(role); };
  const renderView = () => {
    switch(mode) {
      case 'teacher': return <TeacherView onSwitch={handleRoleSelection} />;
      case 'student': return <StudentView onSwitch={handleRoleSelection} />;
      default: return <RoleSelection onSelectRole={handleRoleSelection} />;
    }
  };
  return (<div><main>{renderView()}</main></div>);
}