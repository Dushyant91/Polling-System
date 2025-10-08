const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

// In-memory store
let currentPoll = null;
let students = {}; // socketId -> {name, answered: bool}
let results = {}; // option -> { count: number, voters: string[] }
let answerTimeout = null;

io.on('connection', (socket) => {
  console.log('connect', socket.id);

  // MODIFIED: Accept 'correctAnswer' from the frontend
  socket.on('teacher:createPoll', ({ question, options, timeLimit, correctAnswer }) => {
    // MODIFIED: Store correctAnswer along with other poll data
    currentPoll = { 
        question, 
        options, 
        active: true, 
        createdAt: Date.now(), 
        timeLimit: timeLimit || 60,
        correctAnswer 
    };
    
    results = {};
    // MODIFIED: Initialize results with count and voters array
    options.forEach(opt => results[opt] = { count: 0, voters: [] });

    Object.keys(students).forEach(k => students[k].answered = false);
    io.emit('poll:started', { currentPoll, studentsCount: Object.keys(students).length });
    
    clearTimeout(answerTimeout);
    answerTimeout = setTimeout(() => {
      if (currentPoll) {
        currentPoll.active = false;
        // MODIFIED: Send correctAnswer when poll ends automatically
        io.emit('poll:ended', { results, correctAnswer: currentPoll.correctAnswer });
      }
    }, currentPoll.timeLimit * 1000);
  });

  socket.on('student:join', ({ name }) => {
    students[socket.id] = { name, answered: false };
    socket.emit('joined', { id: socket.id });
    io.emit('students:update', { students: Object.values(students).map(s=>s.name) });
    if (currentPoll) {
      socket.emit('poll:update', { currentPoll, results });
    }
  });

  socket.on('student:answer', ({ option }) => {
    if (!currentPoll || !currentPoll.active) {
      return socket.emit('error', { message: 'No active poll' });
    }
    if (!students[socket.id]) {
      return socket.emit('error', { message: 'You must join first.' });
    }
    if (students[socket.id].answered) {
      return socket.emit('error', { message: 'Already answered' });
    }

    students[socket.id].answered = true;
    const studentName = students[socket.id].name;

    // MODIFIED: Store the student's name with their answer
    if (results[option]) {
      results[option].count += 1;
      results[option].voters.push(studentName);
    }

    io.emit('poll:results', { results, answeredCount: Object.values(students).filter(s => s.answered).length });

    if (Object.values(students).length > 0 && Object.values(students).every(s => s.answered)) {
      currentPoll.active = false;
      clearTimeout(answerTimeout);
      // MODIFIED: Send correctAnswer when poll ends early
      io.emit('poll:ended', { results, correctAnswer: currentPoll.correctAnswer });
    }
  });


  socket.on('disconnect', () => {
    console.log('disconnect', socket.id);
    delete students[socket.id];
    io.emit('students:update', { students: Object.values(students).map(s=>s.name) });
  });

  socket.on('teacher:endPoll', ()=> {
    if (currentPoll) {
      currentPoll.active = false;
      clearTimeout(answerTimeout);
      // MODIFIED: Send correctAnswer when poll is ended manually
      io.emit('poll:ended', { results, correctAnswer: currentPoll.correctAnswer });
    }
  });
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, ()=> console.log('Server running on', PORT));