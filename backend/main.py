# FastAPI backend para proxy de Google Gemini API
# La clave de Google AI Studio se guarda en el servidor, nunca en el cliente.
import os
from typing import Any

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

load_dotenv()  # Carga variables de .env si existe
GEMINI_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "").strip()

if not GEMINI_KEY:
    raise RuntimeError("Falta la variable de entorno GEMINI_API_KEY")

# Si el usuario define un modelo específico, se usa solo ese; si no, se usa la lista por defecto.
if GEMINI_MODEL:
    GEMINI_MODELOS = [GEMINI_MODEL]
else:
    GEMINI_MODELOS = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"]

app = FastAPI(title="AIholidays Gemini Proxy")

# CORS para desarrollo local y producción
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://pauquen.github.io",
    ],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


class ChatRequest(BaseModel):
    body: dict[str, Any]


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.post("/gemini")
async def gemini(req: ChatRequest):
    sin_conexion = "No se pudo conectar con el chat. Intenta otra vez."
    for i, modelo in enumerate(GEMINI_MODELOS):
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                r = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/{modelo}:generateContent",
                    headers={
                        "Content-Type": "application/json",
                        "x-goog-api-key": GEMINI_KEY,
                    },
                    json=req.body,
                )
        except Exception:
            raise HTTPException(status_code=502, detail=sin_conexion)

        data = r.json() if r.status_code == 200 else {}
        # Si el modelo ya no existe, prueba con el siguiente de la lista.
        if r.status_code == 404 and i < len(GEMINI_MODELOS) - 1:
            continue
        if not r.is_success:
            detalle = ""
            if isinstance(data, dict):
                detalle = str(data.get("error", {}))
            raise HTTPException(
                status_code=r.status_code, detail=detalle or sin_conexion
            )

        partes = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
        texto = "".join(p.get("text", "") for p in partes).strip()
        if not texto:
            raise HTTPException(
                status_code=500,
                detail="El chat no respondió esta vez. Intenta de nuevo.",
            )
        return {"texto": texto}

    raise HTTPException(status_code=502, detail=sin_conexion)
