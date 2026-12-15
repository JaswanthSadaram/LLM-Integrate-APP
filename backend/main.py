import os

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from openai import AsyncOpenAI

load_dotenv()

app = FastAPI()

origins = ['http://localhost:5173', 'http://127.0.0.1:5173']


class UserQuery(BaseModel):
    userQuery: str


class LLM:
    def __init__(self):
        self.messages = [
            {
                "role": "system",
                "content": "You are a helpful assistant and your name is jaguar"
            }
        ]
        self.llm = AsyncOpenAI(
            base_url='https://api.groq.com/openai/v1',
            api_key=os.getenv("GROQ_API_KEY")
        )

    async def sendQuery(self, userQuery):
        self.messages.append(
            {"role": "user",
             "content": userQuery}
        )
        full_response = []
        try:
            # AsyncOpenAI.create is a coroutine: it must be awaited to get the stream
            stream = await self.llm.chat.completions.create(
                model="openai/gpt-oss-120b",
                messages=self.messages,
                stream=True
            )
            async for chunk in stream:
                if not chunk.choices:
                    continue
                content = chunk.choices[0].delta.content
                if content:
                    full_response.append(content)
                    yield content
        except Exception as ex:
            # Drop the unanswered user message so history stays consistent
            self.messages.pop()
            yield f"\n[Error: {ex}]"
            return
        self.messages.append(
            {"role": "assistant", "content": "".join(full_response)})


app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=['*'],
    allow_headers=['*']
)

llm = LLM()


@app.get('/')
def read_root():
    return {'Hello': "Hello"}


@app.post('/user-query')
async def user_query(body: UserQuery):
    return StreamingResponse(
        llm.sendQuery(userQuery=body.userQuery),
        media_type="text/plain; charset=utf-8"
    )
