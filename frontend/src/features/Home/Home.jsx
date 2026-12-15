import './Home.css'
import axiosClient from '../../axiosClient'
import { useState } from 'react'

export default function Home() {
    const [query, setQuery] = useState('Who are you!')
    const [messages, setMessages] = useState([])
    const [isStreaming, setIsStreaming] = useState(false)

    function appendToLastMessage(text) {
        setMessages((prev) => {
            const updated = [...prev]
            const lastIndex = updated.length - 1
            updated[lastIndex] = {
                ...updated[lastIndex],
                content: updated[lastIndex].content + text,
            }
            return updated
        })
    }

    async function sendQuery() {
        const userQuery = query.trim()
        if (!userQuery || isStreaming) return

        // Add the user's message plus an empty assistant message that the stream fills in
        setMessages((prev) => [
            ...prev,
            { role: 'user', content: userQuery },
            { role: 'assistant', content: '' },
        ])
        setQuery('')
        setIsStreaming(true)

        try {
            // The axiosClient response interceptor already returns response.data,
            // so with responseType 'stream' this is the ReadableStream itself.
            const stream = await axiosClient.post('/user-query', {
                userQuery
            },
                {
                    responseType: 'stream',
                    adapter: 'fetch',
                    timeout: 0, // a streamed answer can take longer than the default 10s
                }
            )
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
            appendToLastMessage(`\n[Error: ${ex.message}]`)
        }
        finally {
            setIsStreaming(false)
        }
    }

    return <div id='Home'>
        <div id="chatWindow">
            {messages.map((msg, index) => (
                <div key={index} className={msg.role} style={{ whiteSpace: 'pre-wrap' }}>
                    {msg.content}
                </div>
            ))}
        </div>
        <div id="messageInbox">
            <form onSubmit={(e) => { e.preventDefault(); sendQuery() }}>
                <textarea value={query} onChange={(e) => { setQuery(e.target.value) }} name="userInput" id="userInput" rows={5} cols={100} style={{ margin: '0px', padding: '0px' }} ></textarea>
                <button type='submit' disabled={isStreaming}>{isStreaming ? 'Sending...' : 'Send'}</button>
            </form>
        </div>

    </div>
}
