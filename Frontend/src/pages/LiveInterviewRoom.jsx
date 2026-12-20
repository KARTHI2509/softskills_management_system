/*
------------------------------------------------
File: LiveInterviewRoom.jsx
Purpose: Real-time 1-on-1 WebRTC Live Video & Audio Mock Interview Room with Pre-Call Camera/Mic Permission Gate & Bi-Directional Signaling Engine.
Responsibilities: Prompts browser camera/mic permissions via interactive button, previews local camera, manages WebRTC peer connection with STUN/TURN relays, dual video feeds, and live teacher scoring panel.
Dependencies: react, react-router-dom, axiosClient, lucide-react
------------------------------------------------
*/

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axiosClient from '../api/axiosClient';

// ICE servers. Configure your own TURN relay in production via Vite env vars:
//   VITE_TURN_URLS=turn:turn.example.com:3478,turns:turn.example.com:443?transport=tcp
//   VITE_TURN_USERNAME=...   VITE_TURN_CREDENTIAL=...
// Without them it falls back to the free shared Open Relay servers (fine for demos, not for production).
const buildIceServers = () => {
  const servers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ];
  const urls = (import.meta.env.VITE_TURN_URLS || '').split(',').map((u) => u.trim()).filter(Boolean);
  if (urls.length > 0) {
    servers.push({
      urls,
      username: import.meta.env.VITE_TURN_USERNAME || '',
      credential: import.meta.env.VITE_TURN_CREDENTIAL || ''
    });
  } else {
    servers.push({
      urls: [
        'turn:openrelay.metered.ca:80',
        'turn:openrelay.metered.ca:443',
        'turns:openrelay.metered.ca:443?transport=tcp'
      ],
      username: 'openrelayproject',
      credential: 'openrelayproject'
    });
  }
  return servers;
};

import { 
  Video, VideoOff, Mic, MicOff, PhoneOff, Award, CheckCircle, 
  User, Clock, MessageSquare, AlertCircle, Sparkles, Sliders, RefreshCw, ShieldCheck, Lock 
} from 'lucide-react';

const LiveInterviewRoom = () => {
  const { sessionId } = useParams();
  const navigate = useNavigate();

  const [session, setSession] = useState(null);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [userRole, setUserRole] = useState('STUDENT');
  const [peerId, setPeerId] = useState(null);

  // Permission & Pre-call States
  const [hasPermission, setHasPermission] = useState(false);
  const [permissionRequested, setPermissionRequested] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [inRoom, setInRoom] = useState(false);

  // WebRTC & Media States
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [audioMuted, setAudioMuted] = useState(false);
  const [videoMuted, setVideoMuted] = useState(false);
  const [connected, setConnected] = useState(false);
  const [webrtcStatus, setWebrtcStatus] = useState('Initializing...');
  const [errorMsg, setErrorMsg] = useState(null);
  const [elapsedTime, setElapsedTime] = useState(0);

  // Faculty Live Evaluation Scorecard
  const [commScore, setCommScore] = useState(80);
  const [techScore, setTechScore] = useState(85);
  const [confScore, setConfScore] = useState(75);
  const [facultyFeedback, setFacultyFeedback] = useState('');
  const [submittingEval, setSubmittingEval] = useState(false);
  const [evalSuccess, setEvalSuccess] = useState(false);

  // Refs for WebRTC & Polling
  const localVideoRef = useRef(null);
  const previewVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const pcRef = useRef(null);
  const pollIntervalRef = useRef(null);
  const timerRef = useRef(null);
  const iceCandidatesQueueRef = useRef([]);

  // Fetch session details & user profile, and attempt auto media stream acquisition
  useEffect(() => {
    const initRoom = async () => {
      try {
        const profileRes = await axiosClient.get('/auth/profile');
        if (profileRes.data.success) {
          const user = profileRes.data.user;
          setCurrentUserId(user.user_id);
          setUserRole(user.role);

          const sessionRes = await axiosClient.get(`/live-interview/session/${sessionId}`);
          if (sessionRes.data.success) {
            const sess = sessionRes.data.session;
            setSession(sess);

            // Determine target peer ID
            const isFaculty = user.role === 'FACULTY' || user.role === 'ADMIN' || user.user_id === sess.faculty_id;
            const targetPeerId = isFaculty ? sess.student_id : sess.faculty_id;
            setPeerId(targetPeerId);

            // Update status to LIVE if scheduled
            if (sess.status === 'SCHEDULED') {
              axiosClient.put(`/live-interview/status/${sessionId}`, { status: 'LIVE' });
            }

            // Auto-request media stream if permission was previously granted
            requestMediaPermission(true);
          }
        }
      } catch (err) {
        console.error('Room init error:', err);
        setErrorMsg('Failed to initialize live room. Please check your connection.');
      }
    };

    initRoom();
  }, [sessionId]);

  // Request Camera & Mic Permission Explicitly
  const requestMediaPermission = async (autoEnter = false) => {
    setPermissionRequested(true);
    setPermissionDenied(false);
    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true
      });
      setLocalStream(stream);
      setHasPermission(true);
      setPermissionDenied(false);

      if (previewVideoRef.current) {
        previewVideoRef.current.srcObject = stream;
        previewVideoRef.current.muted = true;
        previewVideoRef.current.play().catch(console.error);
      }

      if (autoEnter) {
        setInRoom(true);
      }
    } catch (err) {
      console.error('Camera/Mic permission error:', err);
      if (!autoEnter) {
        setPermissionDenied(true);
        setErrorMsg('Browser camera/microphone permission was denied or blocked.');
      }
    }
  };

  // Callback Ref for Preview Video Element
  const setPreviewVideoRef = (node) => {
    previewVideoRef.current = node;
    if (node && localStream) {
      node.srcObject = localStream;
      node.muted = true;
      node.play().catch(e => console.log('Preview video play:', e));
    }
  };

  // Callback Ref for Local Video Element
  const setLocalVideoRef = (node) => {
    localVideoRef.current = node;
    if (node && localStream) {
      node.srcObject = localStream;
      node.muted = true;
      node.play().catch(e => console.log('Local video play:', e));
    }
  };

  // Callback Ref for Remote Video Element
  const setRemoteVideoRef = (node) => {
    remoteVideoRef.current = node;
    if (node && remoteStream) {
      node.srcObject = remoteStream;
      node.play().catch(e => console.log('Remote video play:', e));
    }
  };

  // Force Remote Video Playback on click
  const handleRemoteVideoClick = () => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.play().catch(console.error);
    }
  };

  // Bind localStream to video elements whenever localStream changes
  useEffect(() => {
    if (localStream) {
      if (previewVideoRef.current) {
        previewVideoRef.current.srcObject = localStream;
        previewVideoRef.current.muted = true;
        previewVideoRef.current.play().catch(console.error);
      }
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = localStream;
        localVideoRef.current.muted = true;
        localVideoRef.current.play().catch(console.error);
      }
    }
  }, [localStream]);

  // Bind remoteStream to remote video element
  useEffect(() => {
    if (remoteStream && remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
      remoteVideoRef.current.play().catch(console.error);
    }
  }, [remoteStream]);

  // Flush queued ICE candidates
  const flushIceCandidates = async () => {
    if (pcRef.current && pcRef.current.remoteDescription && iceCandidatesQueueRef.current.length > 0) {
      console.log(`Flushing ${iceCandidatesQueueRef.current.length} queued ICE candidates...`);
      while (iceCandidatesQueueRef.current.length > 0) {
        const cand = iceCandidatesQueueRef.current.shift();
        try {
          await pcRef.current.addIceCandidate(cand);
        } catch (e) {
          console.error('Buffered ICE candidate add error:', e);
        }
      }
    }
  };

  // Create a Fresh RTCPeerConnection and Initiate Fresh SDP Offer
  const setupPeerConnection = async () => {
    if (!currentUserId || !peerId || !localStream) return;

    if (pcRef.current) {
      console.log('Closing existing RTCPeerConnection for clean re-handshake...');
      pcRef.current.close();
    }
    iceCandidatesQueueRef.current = [];
    setConnected(false);
    setRemoteStream(null);
    setWebrtcStatus('Connecting to WebRTC STUN/TURN Relays...');

    const pc = new RTCPeerConnection({
      iceServers: buildIceServers(),
      iceCandidatePoolSize: 4
    });
    pcRef.current = pc;

    // Add local tracks
    localStream.getTracks().forEach(track => pc.addTrack(track, localStream));

    // Universal Remote tracks listener
    pc.ontrack = (event) => {
      console.log('Remote WebRTC track received:', event);
      setWebrtcStatus('🟢 Remote Video/Audio Track Received!');
      setConnected(true);

      if (event.streams && event.streams[0]) {
        const stream = event.streams[0];
        setRemoteStream(stream);
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = stream;
          remoteVideoRef.current.play().catch(e => console.log('Remote video play:', e));
        }
      } else {
        setRemoteStream(prevStream => {
          const newStream = prevStream ? new MediaStream(prevStream.getTracks()) : new MediaStream();
          if (event.track) {
            newStream.addTrack(event.track);
          }
          if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = newStream;
            remoteVideoRef.current.play().catch(e => console.log('Remote video play:', e));
          }
          return newStream;
        });
      }
    };

    // Connection state listeners
    pc.onconnectionstatechange = () => {
      console.log('WebRTC Connection State:', pc.connectionState);
      setWebrtcStatus(`WebRTC State: ${pc.connectionState}`);
      if (pc.connectionState === 'connected') setConnected(true);
      else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') setConnected(false);
    };

    pc.oniceconnectionstatechange = () => {
      console.log('WebRTC ICE Connection State:', pc.iceConnectionState);
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        setConnected(true);
        setWebrtcStatus('🟢 Connected via Relay!');
      }
    };

    // ICE candidate handler
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        axiosClient.post('/live-interview/signal/send', {
          sessionId,
          receiverId: peerId,
          signalType: 'ice-candidate',
          payload: event.candidate
        }).catch(console.error);
      }
    };

    // Send "join-room" & "request-offer" signals
    axiosClient.post('/live-interview/signal/send', {
      sessionId,
      receiverId: peerId,
      signalType: 'join-room',
      payload: { joinedAt: new Date() }
    }).catch(console.error);

    // Determine initiator and create offer
    const isInitiator = userRole === 'FACULTY' || userRole === 'ADMIN' || currentUserId === session?.faculty_id;
    if (isInitiator) {
      try {
        console.log('Creating fresh SDP offer...');
        setWebrtcStatus('Creating SDP Offer...');
        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: true
        });
        await pc.setLocalDescription(offer);
        setWebrtcStatus('SDP Offer Sent, waiting for peer answer...');
        await axiosClient.post('/live-interview/signal/send', {
          sessionId,
          receiverId: peerId,
          signalType: 'offer',
          payload: offer
        });
      } catch (err) {
        console.error('Create offer error:', err);
      }
    } else {
      // Non-initiator explicitly requests SDP offer from initiator
      axiosClient.post('/live-interview/signal/send', {
        sessionId,
        receiverId: peerId,
        signalType: 'request-offer',
        payload: { requestedAt: new Date() }
      }).catch(console.error);
    }
  };

  // Re-connect button handler
  const handleReconnect = () => {
    setupPeerConnection();
  };

  // Enter Room
  const handleEnterRoom = () => {
    if (!localStream) {
      requestMediaPermission(true);
      return;
    }
    setInRoom(true);
  };

  // WebRTC Setup Effect when inRoom is true
  useEffect(() => {
    if (!inRoom || !currentUserId || !peerId || !localStream) return;

    let isMounted = true;

    setupPeerConnection();

    // Fast 750ms Signaling Poller
    pollIntervalRef.current = setInterval(async () => {
      try {
        const sigRes = await axiosClient.get(`/live-interview/signal/poll/${sessionId}`);
        if (sigRes.data.success && sigRes.data.signals && sigRes.data.signals.length > 0) {
          for (const sig of sigRes.data.signals) {
            const isInitiator = userRole === 'FACULTY' || userRole === 'ADMIN' || currentUserId === session?.faculty_id;
            const pc = pcRef.current;
            if (!pc) continue;

            if (sig.signal_type === 'join-room' || sig.signal_type === 'request-offer') {
              console.log('Peer join-room/request-offer signal received');
              if (isInitiator && pc.connectionState !== 'connected') {
                setupPeerConnection();
              }
            } else if (sig.signal_type === 'offer') {
              console.log('SDP Offer received from peer');
              setWebrtcStatus('SDP Offer Received, sending Answer...');
              try {
                await pc.setRemoteDescription(new RTCSessionDescription(sig.payload));
                await flushIceCandidates();
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                await axiosClient.post('/live-interview/signal/send', {
                  sessionId,
                  receiverId: peerId,
                  signalType: 'answer',
                  payload: answer
                });
              } catch (offerErr) {
                console.error('Error processing SDP offer:', offerErr);
              }
            } else if (sig.signal_type === 'answer') {
              console.log('SDP Answer received from peer');
              setWebrtcStatus('SDP Answer Received! Completing ICE connection...');
              if (pc.signalingState === 'have-local-offer') {
                try {
                  await pc.setRemoteDescription(new RTCSessionDescription(sig.payload));
                  await flushIceCandidates();
                  setConnected(true);
                } catch (ansErr) {
                  console.error('Error setting remote description for answer:', ansErr);
                }
              }
            } else if (sig.signal_type === 'ice-candidate') {
              const candidate = new RTCIceCandidate(sig.payload);
              if (pc.remoteDescription) {
                try {
                  await pc.addIceCandidate(candidate);
                } catch (iceErr) {
                  console.error('ICE candidate add error:', iceErr);
                }
              } else {
                iceCandidatesQueueRef.current.push(candidate);
              }
            }
          }
        }
      } catch (pollErr) {
        console.error('Signal poll error:', pollErr);
      }
    }, 750);

    timerRef.current = setInterval(() => {
      setElapsedTime(prev => prev + 1);
    }, 1000);

    return () => {
      isMounted = false;
      clearInterval(pollIntervalRef.current);
      clearInterval(timerRef.current);
      if (pcRef.current) pcRef.current.close();
    };
  }, [inRoom, currentUserId, peerId, userRole, session, localStream]);

  const toggleMuteAudio = () => {
    if (localStream) {
      const audioTrack = localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setAudioMuted(!audioTrack.enabled);
      }
    }
  };

  const toggleMuteVideo = () => {
    if (localStream) {
      const videoTrack = localStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setVideoMuted(!videoTrack.enabled);
      }
    }
  };

  const handleEndCall = () => {
    if (pcRef.current) pcRef.current.close();
    if (localStream) localStream.getTracks().forEach(t => t.stop());
    navigate('/live-interview/schedule');
  };

  const handleSubmitEvaluation = async (e) => {
    e.preventDefault();
    setSubmittingEval(true);
    try {
      const res = await axiosClient.post(`/live-interview/evaluate/${sessionId}`, {
        commScore,
        techScore,
        confScore,
        feedback: facultyFeedback
      });

      if (res.data.success) {
        setEvalSuccess(true);
        setTimeout(() => {
          handleEndCall();
        }, 1500);
      }
    } catch (err) {
      console.error('Evaluation submission error:', err);
      alert('Failed to submit evaluation. Please try again.');
    } finally {
      setSubmittingEval(false);
    }
  };

  const formatTimer = (sec) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const overallCalculated = Math.round((parseInt(commScore) + parseInt(techScore) + parseInt(confScore)) / 3);

  // ------------------------------------------------
  // PRE-JOIN PERMISSION GATE SCREEN (Google Meet Style)
  // ------------------------------------------------
  if (!inRoom) {
    return (
      <div className="max-w-4xl mx-auto space-y-8 py-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center justify-center gap-3">
            <span>Live 1-on-1 Interview Pre-Join Room</span>
            <span className="p-2 bg-rose-500/10 text-rose-500 rounded-2xl border border-rose-500/20">
              <Video className="w-6 h-6" />
            </span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {session?.title || 'Live Technical & Soft Skills Interview'} • {userRole === 'STUDENT' ? `Faculty: ${session?.faculty_name || 'Faculty Advisor'}` : `Candidate: ${session?.student_name || 'Student'}`}
          </p>
        </div>

        {/* Pre-Call Permission & Preview Card */}
        <div className="bg-white dark:bg-[#111625] border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-2xl grid md:grid-cols-2 gap-8 items-center">
          {/* Left Column: Camera Preview Box */}
          <div className="space-y-4">
            <div className="relative w-full h-64 bg-slate-950 rounded-3xl overflow-hidden border-2 border-slate-200 dark:border-slate-800 flex items-center justify-center shadow-inner">
              {hasPermission && localStream ? (
                <video
                  ref={setPreviewVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover transform -scale-x-100"
                />
              ) : (
                <div className="text-center p-6 space-y-3">
                  <div className="h-16 w-16 bg-rose-500/10 text-rose-500 rounded-full flex items-center justify-center mx-auto border border-rose-500/20">
                    <VideoOff className="w-8 h-8" />
                  </div>
                  <p className="font-extrabold text-xs text-slate-300">Camera preview inactive</p>
                  <p className="text-[11px] text-slate-500 font-semibold">Click "Allow Camera & Mic Permission" to test your camera.</p>
                </div>
              )}

              {/* Status Badge */}
              <div className="absolute top-3 left-3 bg-slate-900/80 backdrop-blur-md border border-slate-700/50 text-white text-[10px] font-black px-3 py-1 rounded-xl shadow flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${hasPermission ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                <span>{hasPermission ? 'Camera Active' : 'Permission Required'}</span>
              </div>
            </div>

            {hasPermission && (
              <div className="flex items-center justify-center gap-3">
                <button
                  onClick={toggleMuteAudio}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black border transition-all ${
                    audioMuted ? 'bg-rose-500/10 text-rose-500 border-rose-500/30' : 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30'
                  }`}
                >
                  {audioMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  <span>{audioMuted ? 'Mic Muted' : 'Mic Unmuted'}</span>
                </button>

                <button
                  onClick={toggleMuteVideo}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black border transition-all ${
                    videoMuted ? 'bg-rose-500/10 text-rose-500 border-rose-500/30' : 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30'
                  }`}
                >
                  {videoMuted ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                  <span>{videoMuted ? 'Cam Off' : 'Cam On'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Right Column: Permission Trigger Button & Join Controls */}
          <div className="space-y-6">
            <div>
              <h3 className="text-xl font-extrabold text-slate-850 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-6 h-6 text-rose-500" />
                Browser Permission Setup
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Before entering the live video room, click the button below to allow camera & microphone access in your browser.
              </p>
            </div>

            {permissionDenied && (
              <div className="p-4 bg-rose-500/10 border border-rose-500/20 text-rose-500 rounded-2xl text-xs space-y-2">
                <p className="font-extrabold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4" />
                  Camera & Microphone Permission Denied
                </p>
                <p className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold leading-relaxed">
                  How to fix: Click the <strong className="text-rose-500">Lock Icon 🔒</strong> next to the web URL in your browser address bar at the top, change **Camera** & **Microphone** to **ALLOW**, then click the button below again.
                </p>
              </div>
            )}

            {!hasPermission ? (
              <button
                onClick={() => requestMediaPermission(false)}
                className="w-full py-4 bg-gradient-to-r from-rose-600 via-pink-600 to-rose-600 hover:from-rose-500 hover:to-pink-500 text-white font-extrabold text-xs uppercase tracking-wider rounded-2xl transition-all shadow-xl shadow-rose-500/25 flex items-center justify-center gap-2.5 transform hover:scale-105"
              >
                <Video className="w-5 h-5" />
                <span>ALLOW CAMERA & MIC PERMISSION</span>
              </button>
            ) : (
              <div className="space-y-4">
                <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-2xl text-xs font-black flex items-center gap-2">
                  <CheckCircle className="w-5 h-5 text-emerald-500" />
                  <span>Camera & Microphone Ready! Your preview is active.</span>
                </div>

                <button
                  onClick={handleEnterRoom}
                  className="w-full py-4 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold text-xs uppercase tracking-wider rounded-2xl transition-all shadow-xl shadow-emerald-500/25 flex items-center justify-center gap-2.5 transform hover:scale-105"
                >
                  <Sparkles className="w-5 h-5" />
                  <span>ENTER LIVE INTERVIEW ROOM NOW</span>
                </button>
              </div>
            )}

            <div className="pt-4 border-t border-slate-150 dark:border-slate-800/60 flex justify-between items-center text-[11px] font-bold text-slate-400">
              <span className="flex items-center gap-1">
                <Lock className="w-3.5 h-3.5 text-emerald-500" />
                Encrypted Peer Stream
              </span>
              <span>WebRTC STUN/TURN Active</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ------------------------------------------------
  // MAIN LIVE INTERVIEW ROOM SCREEN
  // ------------------------------------------------
  return (
    <div className="space-y-6">
      {/* Top Header Bar */}
      <div className="p-4 bg-white dark:bg-[#111625] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-md flex flex-wrap justify-between items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-rose-500/10 text-rose-500 rounded-2xl border border-rose-500/20">
            <Video className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-extrabold text-base text-slate-850 dark:text-white flex items-center gap-2">
              <span>{session?.title || 'Live 1-on-1 Mock Interview Room'}</span>
              <span className="px-2.5 py-0.5 bg-rose-500/10 text-rose-500 border border-rose-500/20 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                LIVE STREAM
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              {userRole === 'STUDENT'
                ? `Faculty Mentor: ${session?.faculty_name || 'Connecting...'}`
                : `Student Candidate: ${session?.student_name || 'Connecting...'}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button
            onClick={handleReconnect}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 hover:bg-blue-500/20 rounded-xl text-xs font-black uppercase tracking-wider transition-all"
            title="Re-initialize WebRTC peer connection from scratch"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Re-connect Live Video</span>
          </button>

          <div className="px-3.5 py-1.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-black text-slate-700 dark:text-slate-300 flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-rose-500" />
            <span>Duration: {formatTimer(elapsedTime)}</span>
          </div>

          <button
            onClick={handleEndCall}
            className="flex items-center gap-2 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider shadow-lg shadow-rose-600/20 transition-all"
          >
            <PhoneOff className="w-4 h-4" />
            Leave Room
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/20 text-rose-500 rounded-2xl text-xs font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Main Live Room Grid */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Video Feeds */}
        <div className="lg:col-span-2 space-y-6">
          {/* Main Remote Video Stream (Candidate or Faculty) */}
          <div 
            onClick={handleRemoteVideoClick}
            className="relative w-full h-96 bg-slate-950 rounded-3xl overflow-hidden border-2 border-slate-200 dark:border-slate-800 shadow-2xl flex items-center justify-center cursor-pointer"
          >
            {remoteStream ? (
              <video
                ref={setRemoteVideoRef}
                autoPlay
                playsInline
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-center p-8 space-y-3">
                <div className="h-20 w-20 bg-rose-500/10 text-rose-500 rounded-full flex items-center justify-center mx-auto border border-rose-500/20 animate-pulse">
                  <User className="w-10 h-10" />
                </div>
                <p className="font-extrabold text-sm text-slate-300">
                  Waiting for {userRole === 'STUDENT' ? 'Faculty Mentor' : 'Student Candidate'} to connect live...
                </p>
                <p className="text-xs text-rose-400 font-bold flex items-center justify-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-rose-500" />
                  Status: {webrtcStatus}
                </p>
                <button
                  onClick={handleReconnect}
                  className="mt-2 px-4 py-2 bg-rose-500/20 hover:bg-rose-500/30 text-rose-400 border border-rose-500/30 rounded-xl text-xs font-black uppercase tracking-wider transition-all inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Click to Force Fresh Video Handshake Now
                </button>
              </div>
            )}

            {/* Remote Overlay Badge */}
            <div className="absolute top-4 left-4 bg-slate-900/80 backdrop-blur-md border border-slate-700/50 text-white text-xs font-black px-3.5 py-1.5 rounded-xl shadow-lg flex items-center gap-2">
              <span className={`w-2.5 h-2.5 rounded-full ${connected ? 'bg-emerald-500' : 'bg-amber-500 animate-ping'}`} />
              <span>{userRole === 'STUDENT' ? `Faculty: ${session?.faculty_name || 'Connecting...'}` : `Candidate: ${session?.student_name || 'Connecting...'}`}</span>
            </div>
          </div>

          {/* Lower Bar: Local Video & Clear Camera/Mic Action Buttons */}
          <div className="p-4 bg-white dark:bg-[#111625] border border-slate-200 dark:border-slate-800/80 rounded-3xl shadow-md flex flex-wrap items-center justify-between gap-4">
            {/* Local Video Thumbnail */}
            <div className="flex items-center gap-3">
              <div className="w-28 h-20 bg-slate-900 rounded-2xl overflow-hidden border-2 border-rose-500/40 relative shadow-inner">
                <video
                  ref={setLocalVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover transform -scale-x-100"
                />
                <span className="absolute bottom-1.5 left-1.5 text-[9px] font-black bg-black/80 text-white px-2 py-0.5 rounded-md">
                  You ({videoMuted ? 'Cam Off' : 'Cam Live'})
                </span>
              </div>
              <div>
                <p className="font-extrabold text-xs text-slate-850 dark:text-white">Your Camera Preview</p>
                <p className="text-[11px] text-slate-400 font-semibold mt-0.5">
                  {videoMuted ? '🔴 Camera Off' : '🟢 Camera Streaming'} • {audioMuted ? '🔴 Mic Muted' : '🟢 Mic Unmuted'}
                </p>
              </div>
            </div>

            {/* Clear Labeled Action Buttons */}
            <div className="flex items-center gap-3">
              {/* Mic Toggle Button */}
              <button
                onClick={toggleMuteAudio}
                className={`flex items-center gap-2 px-5 py-3 rounded-2xl border text-xs font-black uppercase tracking-wider transition-all transform hover:scale-105 ${
                  audioMuted 
                    ? 'bg-rose-500/10 text-rose-500 border-rose-500/30 shadow-md shadow-rose-500/10' 
                    : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                }`}
              >
                {audioMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>{audioMuted ? 'Mic: MUTED' : 'Mic: UNMUTED'}</span>
              </button>

              {/* Camera Toggle Button */}
              <button
                onClick={toggleMuteVideo}
                className={`flex items-center gap-2 px-5 py-3 rounded-2xl border text-xs font-black uppercase tracking-wider transition-all transform hover:scale-105 ${
                  videoMuted 
                    ? 'bg-rose-500/10 text-rose-500 border-rose-500/30 shadow-md shadow-rose-500/10' 
                    : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                }`}
              >
                {videoMuted ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                <span>{videoMuted ? 'Camera: OFF' : 'Camera: ON'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right 1 Column: Faculty Live Evaluation Panel OR Student Status */}
        <div className="lg:col-span-1 space-y-6">
          {userRole === 'FACULTY' || userRole === 'ADMIN' ? (
            <div className="p-6 bg-white dark:bg-[#111625] border border-slate-200 dark:border-slate-800/80 rounded-3xl shadow-md space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-slate-150 dark:border-slate-800/60">
                <h3 className="font-black text-sm text-slate-850 dark:text-white flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-500" />
                  Live Teacher Evaluation Panel
                </h3>
                <span className="text-[10px] font-black px-2.5 py-1 bg-amber-500/10 text-amber-500 rounded-full border border-amber-500/20 uppercase">
                  Score: {overallCalculated}%
                </span>
              </div>

              <form onSubmit={handleSubmitEvaluation} className="space-y-5">
                {/* Communication Slider */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-black text-slate-700 dark:text-slate-300">
                    <span>Communication & Speech</span>
                    <span className="text-blue-500">{commScore}%</span>
                  </div>
                  <input 
                    type="range" 
                    min="0" 
                    max="100" 
                    value={commScore} 
                    onChange={e => setCommScore(e.target.value)} 
                    className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
                  />
                </div>

                {/* Technical Slider */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-black text-slate-700 dark:text-slate-300">
                    <span>Technical & STAR Logic</span>
                    <span className="text-purple-500">{techScore}%</span>
                  </div>
                  <input 
                    type="range" 
                    min="0" 
                    max="100" 
                    value={techScore} 
                    onChange={e => setTechScore(e.target.value)} 
                    className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-purple-500"
                  />
                </div>

                {/* Confidence Slider */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-black text-slate-700 dark:text-slate-300">
                    <span>Body Language & Confidence</span>
                    <span className="text-amber-500">{confScore}%</span>
                  </div>
                  <input 
                    type="range" 
                    min="0" 
                    max="100" 
                    value={confScore} 
                    onChange={e => setConfScore(e.target.value)} 
                    className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
                  />
                </div>

                {/* Teacher Feedback Notes */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider">
                    Live Teacher Feedback & Actionable Notes
                  </label>
                  <textarea
                    rows="4"
                    value={facultyFeedback}
                    onChange={e => setFacultyFeedback(e.target.value)}
                    placeholder="Provide specific feedback on student's spoken pitch, STAR method structure, and tone..."
                    className="w-full p-3.5 border border-slate-200 dark:border-slate-800 dark:bg-[#0a0f1d] bg-transparent rounded-2xl text-xs font-semibold focus:ring-2 focus:ring-rose-500 focus:outline-none placeholder-slate-400 text-slate-800 dark:text-slate-200"
                  />
                </div>

                {evalSuccess && (
                  <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 rounded-xl text-xs font-black flex items-center gap-2">
                    <CheckCircle className="w-4 h-4" />
                    Evaluation submitted! Redirecting...
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submittingEval}
                  className="w-full py-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold text-xs uppercase tracking-wider rounded-2xl transition-all shadow-lg shadow-emerald-500/20 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-4 h-4" />
                  {submittingEval ? 'Submitting Scorecard...' : 'Submit Scorecard & Complete'}
                </button>
              </form>
            </div>
          ) : (
            <div className="p-6 bg-white dark:bg-[#111625] border border-slate-200 dark:border-slate-800/80 rounded-3xl shadow-md space-y-6">
              <div className="flex items-center gap-3 pb-4 border-b border-slate-150 dark:border-slate-800/60">
                <div className="p-2 bg-emerald-500/10 text-emerald-500 rounded-xl border border-emerald-500/20">
                  <CheckCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-slate-850 dark:text-white">Live Session In Progress</h3>
                  <p className="text-xs text-slate-400">Faculty is watching & listening live</p>
                </div>
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-slate-150 dark:border-slate-800/50 space-y-3">
                <p className="text-xs font-black text-rose-500 uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Live Spoken Pitch Instructions
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-semibold">
                  1. Speak clearly into your microphone.<br />
                  2. Maintain direct eye contact with your camera.<br />
                  3. Structure your answers using the **STAR Method** (Situation, Task, Action, Result).<br />
                  4. Your faculty mentor will rate your performance live and issue a scorecard upon completion.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default LiveInterviewRoom;
