import React from 'react';
import { useParams } from 'react-router-dom';
import { Card } from '../../../shared/components/Card';

export default function LiveInterviewRoomPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Live Interview Room</h1>
      <Card>
        <p className="text-sm text-slate-500">Session ID: {sessionId}</p>
      </Card>
    </div>
  );
}
