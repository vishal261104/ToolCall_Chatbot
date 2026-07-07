import os
import json
import requests
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from groq import Groq

from dotenv import load_dotenv

app = Flask(__name__, static_folder="static")
CORS(app)

load_dotenv()

GROQ_API_KEY    = os.getenv("GROQ_API_KEY")
WEATHER_API_KEY = os.getenv("WEATHER_API_KEY")

if not GROQ_API_KEY or not WEATHER_API_KEY:
    raise ValueError("Missing API keys. Please set GROQ_API_KEY and WEATHER_API_KEY in the .env file.")

client = Groq(api_key=GROQ_API_KEY)

tools = [
    {
        "type": "function",
        "function": {
            "name": "get_weather",
            "description": "Get current weather for a city",
            "parameters": {
                "type": "object",
                "properties": {
                    "location": {
                        "type": "string",
                        "description": "City name like Mumbai, London",
                    }
                },
                "required": ["location"],
            },
        },
    }
]

def get_weather(location: str) -> str:
    """Fetch live weather data from OpenWeatherMap."""
    url = (
        f"http://api.openweathermap.org/data/2.5/weather"
        f"?q={location}&units=metric&appid={WEATHER_API_KEY}"
    )
    try:
        resp = requests.get(url, timeout=8)
        data = resp.json()
        print(f"[OWM] status={resp.status_code} cod={data.get('cod')} msg={data.get('message','')}")
        if data.get("cod") == 200:
            return json.dumps({
                "location":    data["name"],
                "country":     data["sys"]["country"],
                "temperature": data["main"]["temp"],
                "feels_like":  data["main"]["feels_like"],
                "humidity":    data["main"]["humidity"],
                "wind_speed":  data["wind"]["speed"],
                "description": data["weather"][0]["description"],
                "icon":        data["weather"][0]["icon"],
            })
        else:
            msg = data.get("message", "City not found.")

            if data.get("cod") == 401:
                msg = "OWM_KEY_INACTIVE"
            return json.dumps({"error": msg})
    except Exception as exc:
        print(f"[OWM] Exception: {exc}")
        return json.dumps({"error": str(exc)})

@app.route("/chat", methods=["POST"])
def chat():
    body        = request.get_json(force=True)
    user_msg    = body.get("message", "").strip()
    history     = body.get("history", [])

    if not user_msg:
        return jsonify({"error": "Empty message"}), 400

    messages = [
        {
            "role": "system",
            "content": (
                "You are Zephyr, an intelligent and friendly weather assistant. "
                "Use the get_weather function whenever the user asks about weather "
                "in any city. Respond in a warm, conversational tone. "
                "When giving weather info, mention temperature, conditions, humidity "
                "and wind if available."
            ),
        },
        *history,
        {"role": "user", "content": user_msg},
    ]

    response = client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=messages,
        tools=tools,
        tool_choice="auto",
    )
    response_message = response.choices[0].message

    weather_card = None

    if response_message.tool_calls:
        tool_call   = response_message.tool_calls[0]
        arguments   = json.loads(tool_call.function.arguments)
        location    = arguments["location"]
        weather_raw = get_weather(location)
        weather_obj = json.loads(weather_raw)

        if "error" in weather_obj:
            err = weather_obj["error"]
            if err == "OWM_KEY_INACTIVE":
                reply = (
                    "⚠️ **OpenWeatherMap API key not yet active.** "
                    "Free-tier keys can take up to **2 hours** to activate after registration. "
                    "Please wait a bit and try again!"
                )
            elif "not found" in err.lower():
                reply = f"🤔 I couldn't find a city called **{location}**. Could you double-check the spelling?"
            else:
                reply = f"❌ Weather API error: {err}"
            return jsonify({"reply": reply, "weather_card": None})

        weather_card = weather_obj

        messages.append(response_message)
        messages.append({
            "role":         "tool",
            "tool_call_id": tool_call.id,
            "content":      weather_raw,
        })

        final = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=messages,
            tools=tools,
            tool_choice="auto",
        )
        reply = final.choices[0].message.content
    else:
        reply = response_message.content

    return jsonify({"reply": reply, "weather_card": weather_card})

@app.route("/")
def index():
    return send_from_directory("static", "index.html")

if __name__ == "__main__":
    app.run(debug=True, port=5000)
