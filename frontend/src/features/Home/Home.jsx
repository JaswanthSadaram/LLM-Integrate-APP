import './Home.css'
import axiosClient from '../../axiosClient'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

const SUGGESTIONS = [
    'Who are you?',
    'Explain how streaming API responses work',
    'Write a Python function that reverses a linked list',
]

const markdownComponents = {
    a: (props) => <a {...props} target="_blank" rel="noopener noreferrer" />,
    table: (props) => <div className="table-wrap"><table {...props} /></div>,
}

function friendlyError(ex) {
    if (ex.code === 'ERR_NETWORK') {
        return "Couldn't reach the server. Make sure the backend is running on port 8000."
    }
    return ex.message || 'Something went wrong.'
}

export default function Home() {
    const [query, setQuery] = useState('')
    const [messages, setMessages] = useState([])
    const [isStreaming, setIsStreaming] = useState(false)

    const threadRef = useRef(null)
    const textareaRef = useRef(null)
    const stickToBottom = useRef(true)

    // Keep the newest text in view while streaming, unless the user scrolled up to read
    useEffect(() => {
        const el = threadRef.current
        if (el && stickToBottom.current) el.scrollTop = el.scrollHeight
    }, [messages])

    // Grow the textarea with its content, up to a limit
    useLayoutEffect(() => {
        const el = textareaRef.current
        if (!el) return
        el.style.height = 'auto'
        el.style.height = `${Math.min(el.scrollHeight, 200)}px`
    }, [query])

    function handleScroll() {
        const el = threadRef.current
        stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    }

    function updateLastMessage(patch) {
        setMessages((prev) => {
            const updated = [...prev]
            const lastIndex = updated.length - 1
            updated[lastIndex] = { ...updated[lastIndex], ...patch(updated[lastIndex]) }
            return updated
        })
    }

    const appendToLastMessage = (text) =>
        updateLastMessage((last) => ({ content: last.content + text }))

    async function sendQuery(text = query) {
        const userQuery = text.trim()
        if (!userQuery || isStreaming) return

        // Add the user's message plus an empty assistant message that the stream fills in
        setMessages((prev) => [
            ...prev,
            { role: 'user', content: userQuery },
            { role: 'assistant', content: '' },
        ])
        setQuery('')
        setIsStreaming(true)
        stickToBottom.current = true

        try {
            // The axiosClient response interceptor already returns response.data,
            // so with responseType 'stream' this is the ReadableStream itself.
            const stream = await axiosClient.post('/user-query', { userQuery }, {
                responseType: 'stream',
                adapter: 'fetch',
                timeout: 0, // a streamed answer can take longer than the default 10s
            })
            const reader = stream.getReader()
            const decoder = new TextDecoder()
            while (true) {
                const { value, done } = await reader.read()
                if (done) break
                appendToLastMessage(decoder.decode(value, { stream: true }))
            }
            appendToLastMessage(decoder.decode())
        }
        catch (ex) {
            updateLastMessage(() => ({ error: friendlyError(ex) }))
        }
        finally {
            setIsStreaming(false)
            textareaRef.current?.focus()
        }
    }

    function handleKeyDown(e) {
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            sendQuery()
        }
    }

    const canSend = query.trim().length > 0 && !isStreaming

    return <div className="app">
        <header className="topbar">
            <div className="brand">
                <span className="brand-mark" aria-hidden="true">J</span>
                <span className="brand-name">Jaguar</span>
            </div>
            <span className="model-tag">gpt-oss-120b · Groq</span>
        </header>

        <main className="thread" ref={threadRef} onScroll={handleScroll}>
            <div className="thread-inner" role="log" aria-live="polite">
                {messages.length === 0 ? (
                    <section className="empty">
                        <h1>What can I help with?</h1>
                        <p>Jaguar is a conversational assistant. Answers stream in as they're written.</p>
                        <div className="suggestions">
                            {SUGGESTIONS.map((s) => (
                                <button key={s} type="button" className="suggestion" onClick={() => sendQuery(s)}>
                                    {s}
                                </button>
                            ))}
                        </div>
                    </section>
                ) : messages.map((msg, index) => {
                    const streaming = isStreaming && index === messages.length - 1

                    if (msg.role === 'user') {
                        return <div key={index} className="message user">
                            <div className="bubble">{msg.content}</div>
                        </div>
                    }

                    return <div key={index} className={`message assistant${streaming ? ' streaming' : ''}`}>
                        <span className="avatar" aria-hidden="true">J</span>
                        <div className="body">
                            {msg.content === '' && streaming ? (
                                <div className="thinking" aria-label="Jaguar is thinking">
                                    <span /><span /><span />
                                </div>
                            ) : (
                                <div className="markdown">
                                    <Markdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                                        {msg.content}
                                    </Markdown>
                                </div>
                            )}
                            {msg.error && <p className="error" role="alert">{msg.error}</p>}
                        </div>
                    </div>
                })}
            </div>
        </main>

        <footer className="composer-wrap">
            <form className="composer" onSubmit={(e) => { e.preventDefault(); sendQuery() }}>
                <label htmlFor="userInput" className="visually-hidden">Message Jaguar</label>
                <textarea
                    ref={textareaRef}
                    id="userInput"
                    name="userInput"
                    rows={1}
                    value={query}
                    placeholder="Message Jaguar"
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={handleKeyDown}
                    autoFocus
                />
                <button type="submit" className="send" disabled={!canSend} aria-label="Send message">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                        strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M12 19V5M5 12l7-7 7 7" />
                    </svg>
                </button>
            </form>
            <p className="hint">Enter to send · Shift + Enter for a new line</p>
        </footer>
    </div>
}
