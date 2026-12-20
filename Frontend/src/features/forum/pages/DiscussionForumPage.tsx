import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquare, ThumbsUp } from 'lucide-react';
import { apiGet, apiPost, getApiErrorMessage } from '../../../shared/api/client';
import { Card, CardHeader } from '../../../shared/components/Card';
import { Input } from '../../../shared/components/Input';
import { Button } from '../../../shared/components/Button';
import { PageSkeleton } from '../../../shared/components/Skeleton';
import { EmptyState } from '../../../shared/components/EmptyState';
import { useToast } from '../../../shared/components/Toast';

interface ForumPost {
  post_id: string;
  title: string;
  content: string;
  author_name?: string;
  likes: number;
  created_at: string;
}

export default function DiscussionForumPage() {
  const toast = useToast();
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['forum', 'posts'],
    queryFn: () => apiGet<{ success: boolean; posts: ForumPost[] }>('/forum/posts')
  });

  const createMutation = useMutation({
    mutationFn: () => apiPost('/forum/posts', { title, content }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['forum', 'posts'] });
      setTitle('');
      setContent('');
      toast.success('Post published!');
    },
    onError: (err) => toast.error(getApiErrorMessage(err))
  });

  const likeMutation = useMutation({
    mutationFn: (postId: string) => apiPost(`/forum/posts/${postId}/like`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['forum', 'posts'] })
  });

  if (isLoading) return <PageSkeleton />;
  const posts = data?.posts ?? [];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Discussion Forum</h1>

      <Card>
        <CardHeader title="Start a Discussion" />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-3"
        >
          <Input
            label="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Share an interview experience or question..."
            required
          />
          <textarea
            rows={3}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write your post details..."
            required
            className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <Button type="submit" loading={createMutation.isPending}>
            Publish Post
          </Button>
        </form>
      </Card>

      {posts.length === 0 ? (
        <EmptyState
          icon={<MessageSquare className="h-6 w-6" />}
          title="No discussions yet"
          description="Be the first to start a placement discussion!"
        />
      ) : (
        <div className="space-y-4">
          {posts.map((p) => (
            <Card key={p.post_id}>
              <CardHeader
                title={p.title}
                description={`${p.author_name || 'Member'} · ${new Date(p.created_at).toLocaleDateString()}`}
                action={
                  <Button size="sm" variant="outline" onClick={() => likeMutation.mutate(p.post_id)}>
                    <ThumbsUp className="h-3.5 w-3.5" />
                    {p.likes}
                  </Button>
                }
              />
              <p className="text-sm text-slate-700 dark:text-slate-300">{p.content}</p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
