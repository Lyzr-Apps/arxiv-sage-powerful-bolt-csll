'use client'

import React, { useState, useRef, useEffect, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet'
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import {
  FiSend,
  FiPlus,
  FiMenu,
  FiExternalLink,
  FiCopy,
  FiChevronDown,
  FiChevronUp,
  FiBookOpen,
  FiSearch,
  FiClock,
  FiTag,
  FiUser,
  FiCalendar,
  FiX,
  FiMessageSquare,
  FiGrid,
  FiCheck,
  FiAlertCircle,
  FiActivity
} from 'react-icons/fi'

// ─── Constants ───────────────────────────────────────────────────────

const AGENT_ID = '699805665c2b072508969117'

const SUGGESTED_QUERIES = [
  'Latest papers in machine learning',
  "What's new in cs.AI today?",
  'Explain transformer architectures',
  'Browse physics categories',
  'Find papers on quantum computing',
]

const SAMPLE_MESSAGES: Message[] = [
  {
    id: 's1',
    role: 'user',
    content: 'Find recent papers on large language models',
    timestamp: new Date(Date.now() - 120000),
  },
  {
    id: 's2',
    role: 'assistant',
    content: 'Here are some recent papers on large language models from ArXiv. These papers cover topics including scaling laws, fine-tuning techniques, and novel architectures for improving LLM performance.',
    papers: [
      {
        title: 'Scaling Laws for Neural Language Models',
        authors: 'Jared Kaplan, Sam McCandlish, Tom Henighan, Tom B. Brown',
        abstract: 'We study empirical scaling laws for language model performance on the cross-entropy loss. The loss scales as a power-law with model size, dataset size, and the amount of compute used for training, with some trends spanning more than seven orders of magnitude.',
        arxiv_id: '2001.08361',
        published_date: '2024-12-15',
        categories: 'cs.CL, cs.LG',
        url: 'https://arxiv.org/abs/2001.08361',
      },
      {
        title: 'Constitutional AI: Harmlessness from AI Feedback',
        authors: 'Yuntao Bai, Saurav Kadavath, Sandipan Kundu, Amanda Askell',
        abstract: 'As AI systems become more capable, we would like to enlist their help to supervise other AIs. We experiment with methods for training a harmless AI assistant through self-improvement, without any human labels identifying harmful outputs.',
        arxiv_id: '2212.08073',
        published_date: '2024-11-28',
        categories: 'cs.CL, cs.AI',
        url: 'https://arxiv.org/abs/2212.08073',
      },
      {
        title: 'Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks',
        authors: 'Patrick Lewis, Ethan Perez, Aleksandra Piktus, Fabio Petroni',
        abstract: 'Large pre-trained language models have been shown to store factual knowledge in their parameters. However, their ability to access and precisely manipulate knowledge is still limited. We explore retrieval-augmented generation approaches.',
        arxiv_id: '2005.11401',
        published_date: '2024-10-05',
        categories: 'cs.CL, cs.IR',
        url: 'https://arxiv.org/abs/2005.11401',
      },
    ],
    categories: [],
    query_type: 'search',
    timestamp: new Date(Date.now() - 115000),
  },
]

// ─── Types ───────────────────────────────────────────────────────────

interface Paper {
  title: string
  authors: string
  abstract: string
  arxiv_id: string
  published_date: string
  categories: string
  url: string
}

interface Category {
  id: string
  name: string
}

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  papers?: Paper[]
  categories?: Category[]
  query_type?: string
  timestamp: Date
}

interface Conversation {
  id: string
  title: string
  messages: Message[]
  session_id: string
  created_at: Date
}

// ─── Helpers ─────────────────────────────────────────────────────────

function generateId(): string {
  return Math.random().toString(36).substring(2) + Date.now().toString(36)
}

function formatTimestamp(date: Date): string {
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMin = Math.floor(diffMs / 60000)
  if (diffMin < 1) return 'Just now'
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDay = Math.floor(diffHr / 24)
  return `${diffDay}d ago`
}

function truncateAuthors(authors: string, max: number = 3): string {
  if (!authors) return 'Unknown authors'
  const list = authors.split(',').map((a) => a.trim())
  if (list.length <= max) return authors
  return list.slice(0, max).join(', ') + ` +${list.length - max} more`
}

// ─── Markdown Renderer ──────────────────────────────────────────────

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1 font-serif">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1 font-serif">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2 font-serif">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm leading-relaxed">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm leading-relaxed">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm leading-relaxed">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

// ─── Error Boundary ──────────────────────────────────────────────────

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2 font-serif">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ─── Sub-Components ──────────────────────────────────────────────────

function PaperCard({
  paper,
  onViewDetails,
}: {
  paper: Paper
  onViewDetails: (paper: Paper) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const categoryList = paper.categories
    ? paper.categories.split(',').map((c) => c.trim()).filter(Boolean)
    : []

  return (
    <Card className="shadow-md hover:shadow-lg transition-shadow duration-300 bg-card border-border">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <a
            href={paper.url || `https://arxiv.org/abs/${paper.arxiv_id || ''}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-semibold font-serif text-primary hover:underline leading-snug flex-1"
          >
            {paper.title || 'Untitled Paper'}
          </a>
          <a
            href={paper.url || `https://arxiv.org/abs/${paper.arxiv_id || ''}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-muted-foreground hover:text-primary flex-shrink-0 mt-0.5"
          >
            <FiExternalLink className="w-4 h-4" />
          </a>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <FiUser className="w-3 h-3 flex-shrink-0" />
          <span className="truncate">{truncateAuthors(paper.authors || '')}</span>
        </div>

        {paper.published_date && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <FiCalendar className="w-3 h-3 flex-shrink-0" />
            <span>{paper.published_date}</span>
          </div>
        )}

        {categoryList.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {categoryList.map((cat, idx) => (
              <Badge
                key={idx}
                variant="secondary"
                className="text-xs px-2 py-0.5 bg-secondary text-secondary-foreground"
              >
                {cat}
              </Badge>
            ))}
          </div>
        )}

        {paper.abstract && (
          <div>
            <p className={cn('text-xs text-muted-foreground leading-relaxed', !expanded && 'line-clamp-2')}>
              {paper.abstract}
            </p>
            <button
              onClick={() => setExpanded(!expanded)}
              className="text-xs text-primary hover:underline mt-1 flex items-center gap-1"
            >
              {expanded ? (
                <>
                  Show less <FiChevronUp className="w-3 h-3" />
                </>
              ) : (
                <>
                  Read more <FiChevronDown className="w-3 h-3" />
                </>
              )}
            </button>
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          {paper.arxiv_id && (
            <span className="text-xs font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded">
              {paper.arxiv_id}
            </span>
          )}
          <Button
            size="sm"
            variant="outline"
            className="ml-auto text-xs h-7 border-primary/30 text-primary hover:bg-primary hover:text-primary-foreground"
            onClick={() => onViewDetails(paper)}
          >
            View Details
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function CategoryChips({
  categories,
  onCategoryClick,
}: {
  categories: Category[]
  onCategoryClick: (category: Category) => void
}) {
  if (!Array.isArray(categories) || categories.length === 0) return null
  return (
    <div className="flex flex-wrap gap-2 mt-2">
      {categories.map((cat, idx) => (
        <button
          key={idx}
          onClick={() => onCategoryClick(cat)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-accent/10 text-accent border border-accent/20 hover:bg-accent hover:text-accent-foreground transition-colors duration-200 cursor-pointer"
        >
          <FiTag className="w-3 h-3" />
          {cat.name || cat.id || 'Unknown'}
        </button>
      ))}
    </div>
  )
}

function LoadingSkeleton() {
  return (
    <div className="flex gap-3 px-4 md:px-8 py-4 max-w-3xl">
      <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
        <FiBookOpen className="w-4 h-4 text-primary" />
      </div>
      <div className="flex-1 space-y-3">
        <Skeleton className="h-4 w-3/4 bg-muted" />
        <Skeleton className="h-4 w-1/2 bg-muted" />
        <div className="space-y-2 mt-4">
          <Skeleton className="h-24 w-full rounded-lg bg-muted" />
          <Skeleton className="h-24 w-full rounded-lg bg-muted" />
        </div>
      </div>
    </div>
  )
}

function WelcomeState({ onSuggestionClick }: { onSuggestionClick: (q: string) => void }) {
  return (
    <div className="flex-1 flex items-center justify-center p-6">
      <div className="text-center max-w-lg space-y-6">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-2">
          <FiBookOpen className="w-8 h-8 text-primary" />
        </div>
        <h1 className="text-3xl md:text-4xl font-bold font-serif text-foreground leading-tight">
          Discover Research, Simplified
        </h1>
        <p className="text-muted-foreground text-base leading-relaxed">
          Search ArXiv papers, get summaries, explore categories, and stay up to date with the latest research.
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          {SUGGESTED_QUERIES.map((q, idx) => (
            <button
              key={idx}
              onClick={() => onSuggestionClick(q)}
              className="px-4 py-2 rounded-full text-sm bg-secondary text-secondary-foreground border border-border hover:bg-primary hover:text-primary-foreground transition-colors duration-200"
            >
              {q}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function DetailPanel({
  paper,
  onClose,
}: {
  paper: Paper | null
  onClose: () => void
}) {
  const [copied, setCopied] = useState(false)

  if (!paper) return null

  const allAuthors = paper.authors || 'Unknown'
  const categoryList = paper.categories
    ? paper.categories.split(',').map((c) => c.trim()).filter(Boolean)
    : []

  const citation = `${allAuthors}. "${paper.title || 'Untitled'}." arXiv:${paper.arxiv_id || 'N/A'} (${paper.published_date || 'N/A'}).`

  const handleCopy = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(citation).then(() => {
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      })
    }
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between p-4 border-b border-border">
        <h3 className="font-semibold font-serif text-foreground text-sm">Paper Details</h3>
        <button onClick={onClose} className="p-1 rounded hover:bg-muted transition-colors">
          <FiX className="w-4 h-4 text-muted-foreground" />
        </button>
      </div>
      <ScrollArea className="flex-1">
        <div className="p-4 space-y-5">
          <div>
            <h2 className="text-lg font-bold font-serif text-foreground leading-snug">
              {paper.title || 'Untitled Paper'}
            </h2>
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">
              <FiUser className="w-3 h-3" /> Authors
            </div>
            <p className="text-sm text-foreground leading-relaxed">{allAuthors}</p>
          </div>

          {paper.arxiv_id && (
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">
                <FiTag className="w-3 h-3" /> ArXiv ID
              </div>
              <span className="inline-block font-mono text-sm bg-muted px-2 py-1 rounded text-foreground">
                {paper.arxiv_id}
              </span>
            </div>
          )}

          {paper.published_date && (
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">
                <FiCalendar className="w-3 h-3" /> Published
              </div>
              <p className="text-sm text-foreground">{paper.published_date}</p>
            </div>
          )}

          {categoryList.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">
                <FiGrid className="w-3 h-3" /> Categories
              </div>
              <div className="flex flex-wrap gap-1.5">
                {categoryList.map((cat, idx) => (
                  <Badge key={idx} variant="secondary" className="text-xs">
                    {cat}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {paper.abstract && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">
                <FiBookOpen className="w-3 h-3" /> Abstract
              </div>
              <p className="text-sm text-foreground leading-relaxed">{paper.abstract}</p>
            </div>
          )}

          <Separator className="bg-border" />

          <div className="space-y-2">
            <a
              href={paper.url || `https://arxiv.org/abs/${paper.arxiv_id || ''}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full"
            >
              <Button className="w-full bg-primary text-primary-foreground hover:bg-primary/90">
                <FiExternalLink className="w-4 h-4 mr-2" />
                Open on ArXiv
              </Button>
            </a>
            <Button
              variant="outline"
              className="w-full border-border text-foreground hover:bg-muted"
              onClick={handleCopy}
            >
              {copied ? (
                <>
                  <FiCheck className="w-4 h-4 mr-2 text-green-600" />
                  Copied!
                </>
              ) : (
                <>
                  <FiCopy className="w-4 h-4 mr-2" />
                  Copy Citation
                </>
              )}
            </Button>
          </div>
        </div>
      </ScrollArea>
    </div>
  )
}

function AgentStatusBar({ isActive }: { isActive: boolean }) {
  return (
    <div className="border-t border-border bg-card/50 px-4 py-2 flex items-center justify-between text-xs text-muted-foreground">
      <div className="flex items-center gap-2">
        <FiActivity className="w-3 h-3" />
        <span className="font-medium">Research Assistant Agent</span>
        <span className="text-muted-foreground/60">|</span>
        <span>ArXiv paper search, metadata, summaries</span>
      </div>
      <div className="flex items-center gap-1.5">
        <span className={cn('w-2 h-2 rounded-full', isActive ? 'bg-accent animate-pulse' : 'bg-green-500')} />
        <span>{isActive ? 'Processing...' : 'Ready'}</span>
      </div>
    </div>
  )
}

// ─── Main Page ───────────────────────────────────────────────────────

export default function Page() {
  // Conversation state
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
  const [inputValue, setInputValue] = useState('')
  const [loading, setLoading] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // UI state
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [detailPaper, setDetailPaper] = useState<Paper | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [showSampleData, setShowSampleData] = useState(false)

  // Refs
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Get active conversation
  const activeConversation = conversations.find((c) => c.id === activeConversationId) || null

  // Messages to display
  const displayMessages = showSampleData && (!activeConversation || activeConversation.messages.length === 0)
    ? SAMPLE_MESSAGES
    : activeConversation?.messages || []

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [displayMessages.length, loading])

  // Auto-focus input
  useEffect(() => {
    textareaRef.current?.focus()
  }, [activeConversationId])

  // Create new conversation
  const createNewConversation = useCallback((): Conversation => {
    const conv: Conversation = {
      id: generateId(),
      title: 'New Research',
      messages: [],
      session_id: generateId(),
      created_at: new Date(),
    }
    setConversations((prev) => [conv, ...prev])
    setActiveConversationId(conv.id)
    setDetailOpen(false)
    setDetailPaper(null)
    return conv
  }, [])

  // Handle send
  const handleSend = useCallback(
    async (text: string) => {
      const trimmed = text.trim()
      if (!trimmed || loading) return

      let conv = activeConversation
      if (!conv) {
        conv = createNewConversation()
      }

      const userMsg: Message = {
        id: generateId(),
        role: 'user',
        content: trimmed,
        timestamp: new Date(),
      }

      // Update conversation title from first message
      const isFirstMessage = conv.messages.length === 0
      const title = isFirstMessage ? trimmed.slice(0, 50) + (trimmed.length > 50 ? '...' : '') : conv.title

      setConversations((prev) =>
        prev.map((c) =>
          c.id === conv!.id
            ? { ...c, title, messages: [...c.messages, userMsg] }
            : c
        )
      )
      setInputValue('')
      setLoading(true)
      setActiveAgentId(AGENT_ID)

      try {
        const result = await callAIAgent(trimmed, AGENT_ID, { session_id: conv.session_id })

        let assistantMsg: Message

        if (result.success) {
          const agentResult = result?.response?.result || {}
          const messageText =
            agentResult?.message || result?.response?.message || 'I received your query but could not generate a structured response.'
          const papers = Array.isArray(agentResult?.papers) ? agentResult.papers : []
          const categories = Array.isArray(agentResult?.categories) ? agentResult.categories : []
          const queryType = agentResult?.query_type || 'general'

          assistantMsg = {
            id: generateId(),
            role: 'assistant',
            content: messageText,
            papers,
            categories,
            query_type: queryType,
            timestamp: new Date(),
          }
        } else {
          assistantMsg = {
            id: generateId(),
            role: 'assistant',
            content: result?.error || 'Something went wrong. Please try again.',
            papers: [],
            categories: [],
            timestamp: new Date(),
          }
        }

        setConversations((prev) =>
          prev.map((c) =>
            c.id === conv!.id
              ? { ...c, messages: [...c.messages, userMsg, assistantMsg] }
              : c
          )
        )
      } catch {
        const errorMsg: Message = {
          id: generateId(),
          role: 'assistant',
          content: 'A network error occurred. Please check your connection and try again.',
          papers: [],
          categories: [],
          timestamp: new Date(),
        }
        setConversations((prev) =>
          prev.map((c) =>
            c.id === conv!.id
              ? { ...c, messages: [...c.messages, userMsg, errorMsg] }
              : c
          )
        )
      } finally {
        setLoading(false)
        setActiveAgentId(null)
      }
    },
    [activeConversation, createNewConversation, loading]
  )

  // Handle suggestion click
  const handleSuggestionClick = useCallback(
    (query: string) => {
      setShowSampleData(false)
      handleSend(query)
    },
    [handleSend]
  )

  // Handle category click
  const handleCategoryClick = useCallback(
    (category: Category) => {
      const query = `Search for papers in category ${category.id || category.name || 'unknown'}`
      handleSend(query)
    },
    [handleSend]
  )

  // Handle view details
  const handleViewDetails = useCallback((paper: Paper) => {
    setDetailPaper(paper)
    setDetailOpen(true)
  }, [])

  // Handle keyboard input
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        handleSend(inputValue)
      }
    },
    [handleSend, inputValue]
  )

  // Handle new chat
  const handleNewChat = useCallback(() => {
    createNewConversation()
    setSidebarOpen(false)
    setShowSampleData(false)
  }, [createNewConversation])

  // Switch conversation
  const switchConversation = useCallback(
    (convId: string) => {
      setActiveConversationId(convId)
      setSidebarOpen(false)
      setDetailOpen(false)
      setDetailPaper(null)
    },
    []
  )

  const showWelcome = displayMessages.length === 0 && !loading

  return (
    <ErrorBoundary>
      <TooltipProvider>
        <div className="h-screen flex flex-col bg-background text-foreground overflow-hidden">
          {/* ─── Header ─────────────────────────────────────── */}
          <header className="flex items-center justify-between px-4 py-3 border-b border-border bg-card shadow-sm z-20 flex-shrink-0">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="p-2 rounded-lg hover:bg-muted transition-colors lg:hidden"
              >
                <FiMenu className="w-5 h-5 text-foreground" />
              </button>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                  <FiBookOpen className="w-4 h-4 text-primary" />
                </div>
                <h1 className="text-lg font-bold font-serif text-foreground hidden sm:block">
                  ArXiv Research Assistant
                </h1>
                <h1 className="text-lg font-bold font-serif text-foreground sm:hidden">
                  ArXiv
                </h1>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">Sample Data</span>
                <Switch
                  checked={showSampleData}
                  onCheckedChange={setShowSampleData}
                />
              </div>
              <Button
                size="sm"
                onClick={handleNewChat}
                className="bg-primary text-primary-foreground hover:bg-primary/90 gap-1.5"
              >
                <FiPlus className="w-4 h-4" />
                <span className="hidden sm:inline">New Chat</span>
              </Button>
            </div>
          </header>

          <div className="flex flex-1 overflow-hidden">
            {/* ─── Left Sidebar ───────────────────────────────── */}
            {/* Desktop sidebar */}
            <aside className="hidden lg:flex w-64 flex-col border-r border-border bg-card/50 flex-shrink-0">
              <div className="p-3 border-b border-border">
                <Button
                  variant="outline"
                  className="w-full justify-start gap-2 border-border text-foreground hover:bg-muted"
                  onClick={handleNewChat}
                >
                  <FiPlus className="w-4 h-4" />
                  New Chat
                </Button>
              </div>
              <ScrollArea className="flex-1">
                <div className="p-2 space-y-1">
                  {conversations.length === 0 ? (
                    <div className="p-4 text-center text-sm text-muted-foreground">
                      <FiMessageSquare className="w-8 h-8 mx-auto mb-2 opacity-40" />
                      <p>No conversations yet</p>
                      <p className="text-xs mt-1">Start a new chat to begin</p>
                    </div>
                  ) : (
                    conversations.map((conv) => (
                      <button
                        key={conv.id}
                        onClick={() => switchConversation(conv.id)}
                        className={cn(
                          'w-full text-left px-3 py-2.5 rounded-lg text-sm transition-colors duration-150',
                          conv.id === activeConversationId
                            ? 'bg-primary/10 text-primary font-medium'
                            : 'text-foreground hover:bg-muted'
                        )}
                      >
                        <div className="flex items-start gap-2">
                          <FiMessageSquare className="w-4 h-4 mt-0.5 flex-shrink-0 opacity-60" />
                          <div className="flex-1 min-w-0">
                            <p className="truncate">{conv.title}</p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {formatTimestamp(conv.created_at)}
                            </p>
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </ScrollArea>
            </aside>

            {/* Mobile sidebar overlay */}
            {sidebarOpen && (
              <div className="fixed inset-0 z-40 lg:hidden">
                <div
                  className="absolute inset-0 bg-black/40"
                  onClick={() => setSidebarOpen(false)}
                />
                <aside className="absolute left-0 top-0 bottom-0 w-72 bg-card border-r border-border shadow-xl flex flex-col">
                  <div className="flex items-center justify-between p-3 border-b border-border">
                    <span className="font-semibold font-serif text-foreground">Conversations</span>
                    <button onClick={() => setSidebarOpen(false)} className="p-1 rounded hover:bg-muted">
                      <FiX className="w-5 h-5 text-muted-foreground" />
                    </button>
                  </div>
                  <div className="p-3">
                    <Button
                      variant="outline"
                      className="w-full justify-start gap-2 border-border text-foreground hover:bg-muted"
                      onClick={handleNewChat}
                    >
                      <FiPlus className="w-4 h-4" />
                      New Chat
                    </Button>
                  </div>
                  <ScrollArea className="flex-1">
                    <div className="p-2 space-y-1">
                      {conversations.length === 0 ? (
                        <div className="p-4 text-center text-sm text-muted-foreground">
                          <p>No conversations yet</p>
                        </div>
                      ) : (
                        conversations.map((conv) => (
                          <button
                            key={conv.id}
                            onClick={() => switchConversation(conv.id)}
                            className={cn(
                              'w-full text-left px-3 py-2.5 rounded-lg text-sm transition-colors',
                              conv.id === activeConversationId
                                ? 'bg-primary/10 text-primary font-medium'
                                : 'text-foreground hover:bg-muted'
                            )}
                          >
                            <div className="flex items-start gap-2">
                              <FiMessageSquare className="w-4 h-4 mt-0.5 flex-shrink-0 opacity-60" />
                              <div className="flex-1 min-w-0">
                                <p className="truncate">{conv.title}</p>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                  {formatTimestamp(conv.created_at)}
                                </p>
                              </div>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </ScrollArea>
                </aside>
              </div>
            )}

            {/* ─── Main Chat Area ─────────────────────────────── */}
            <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
              {/* Messages */}
              <div className="flex-1 overflow-y-auto">
                {showWelcome ? (
                  <WelcomeState onSuggestionClick={handleSuggestionClick} />
                ) : (
                  <div className="pb-4">
                    {displayMessages.map((msg) => (
                      <div key={msg.id} className={cn('px-4 md:px-8 py-3', msg.role === 'assistant' && 'bg-card/40')}>
                        <div className="max-w-3xl mx-auto">
                          {msg.role === 'user' ? (
                            <div className="flex justify-end">
                              <div className="max-w-[80%] bg-primary text-primary-foreground rounded-2xl rounded-br-sm px-4 py-2.5 shadow-sm">
                                <p className="text-sm leading-relaxed">{msg.content}</p>
                              </div>
                            </div>
                          ) : (
                            <div className="flex gap-3">
                              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mt-1">
                                <FiBookOpen className="w-4 h-4 text-primary" />
                              </div>
                              <div className="flex-1 min-w-0 space-y-3">
                                {msg.content && (
                                  <div className="bg-card border border-border rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
                                    {renderMarkdown(msg.content)}
                                  </div>
                                )}

                                {/* Paper cards */}
                                {Array.isArray(msg.papers) && msg.papers.length > 0 && (
                                  <div className="space-y-3">
                                    <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium">
                                      <FiSearch className="w-3 h-3" />
                                      <span>{msg.papers.length} paper{msg.papers.length !== 1 ? 's' : ''} found</span>
                                    </div>
                                    <div className="grid grid-cols-1 gap-3">
                                      {msg.papers.map((paper, idx) => (
                                        <PaperCard
                                          key={idx}
                                          paper={paper}
                                          onViewDetails={handleViewDetails}
                                        />
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* Category chips */}
                                {Array.isArray(msg.categories) && msg.categories.length > 0 && (
                                  <div className="space-y-2">
                                    <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium">
                                      <FiGrid className="w-3 h-3" />
                                      <span>{msg.categories.length} categor{msg.categories.length !== 1 ? 'ies' : 'y'}</span>
                                    </div>
                                    <CategoryChips
                                      categories={msg.categories}
                                      onCategoryClick={handleCategoryClick}
                                    />
                                  </div>
                                )}

                                {/* Query type badge */}
                                {msg.query_type && msg.query_type !== 'general' && (
                                  <div className="flex items-center gap-1.5">
                                    <Badge variant="outline" className="text-xs border-border text-muted-foreground">
                                      <FiClock className="w-3 h-3 mr-1" />
                                      {msg.query_type}
                                    </Badge>
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                    {loading && <LoadingSkeleton />}
                    <div ref={messagesEndRef} />
                  </div>
                )}
              </div>

              {/* ─── Input Bar ─────────────────────────────────── */}
              <div className="flex-shrink-0 border-t border-border bg-card/80 px-4 py-3">
                <div className="max-w-3xl mx-auto">
                  <div className="flex gap-2 items-end">
                    <div className="flex-1 relative">
                      <textarea
                        ref={textareaRef}
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Ask about any research topic..."
                        disabled={loading}
                        rows={1}
                        className="w-full resize-none rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50 min-h-[44px] max-h-[120px]"
                        style={{ lineHeight: '1.65' }}
                        onInput={(e) => {
                          const target = e.target as HTMLTextAreaElement
                          target.style.height = 'auto'
                          target.style.height = Math.min(target.scrollHeight, 120) + 'px'
                        }}
                      />
                    </div>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          size="icon"
                          onClick={() => handleSend(inputValue)}
                          disabled={!inputValue.trim() || loading}
                          className="h-[44px] w-[44px] rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-40 flex-shrink-0"
                        >
                          {loading ? (
                            <div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                          ) : (
                            <FiSend className="w-4 h-4" />
                          )}
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Send message</p>
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <p className="text-xs text-muted-foreground/60 text-center mt-2">
                    Powered by ArXiv
                  </p>
                </div>
              </div>

              {/* Agent status */}
              <AgentStatusBar isActive={activeAgentId !== null} />
            </main>

            {/* ─── Right Detail Panel (Desktop) ───────────────── */}
            {detailOpen && detailPaper && (
              <aside className="hidden md:flex w-80 lg:w-96 border-l border-border bg-card flex-shrink-0 flex-col">
                <DetailPanel paper={detailPaper} onClose={() => { setDetailOpen(false); setDetailPaper(null) }} />
              </aside>
            )}
          </div>

          {/* ─── Right Detail Panel (Mobile Sheet) ────────────── */}
          <Sheet open={detailOpen && !!detailPaper} onOpenChange={(open) => { if (!open) { setDetailOpen(false); setDetailPaper(null) } }}>
            <SheetContent side="right" className="w-full sm:max-w-md p-0 md:hidden bg-card">
              <SheetHeader className="sr-only">
                <SheetTitle>Paper Details</SheetTitle>
                <SheetDescription>Full metadata for the selected paper</SheetDescription>
              </SheetHeader>
              <DetailPanel paper={detailPaper} onClose={() => { setDetailOpen(false); setDetailPaper(null) }} />
            </SheetContent>
          </Sheet>
        </div>
      </TooltipProvider>
    </ErrorBoundary>
  )
}
