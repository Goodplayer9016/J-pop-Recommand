const OPENAI_API_KEY = "";
const OPENAI_MODEL = "gpt-4o";

document.addEventListener("DOMContentLoaded", () => {
    const button = document.getElementById("gptBtn");
    const output = document.getElementById("response_gpt");

    if (!button || !output) return;

    button.addEventListener("click", async () => {
        try {
            output.textContent = "Generating...";

            // 프롬프트 입력 공간
            const promptText = "최근 10년 동안의 대한민국 역사를 알려주세요 **표시 없이 텍스트만 제공하세요.";

            const text = await generateOpenAIText(promptText);
            output.textContent = text;
        } catch (err) {
            const message = err && err.message ? err.message : String(err);
            output.textContent = message;
        }
    });
});

async function generateOpenAIText(userText) {

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
            model: OPENAI_MODEL,
            messages: [
                { role: "system", content: "당신은 친절한 도우미입니다." },
                { role: "user", content: userText },
            ],
            temperature: 1.0,
            max_tokens: 1000,
        }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const apiMessage = data && data.error && data.error.message ? data.error.message : "OpenAI API error";
        throw new Error(apiMessage);
    }

    // 성공 응답은 여기로 온다고 가정(학습용 최소 코드)
    return data.choices[0].message.content;
}

// 학습 편의: 콘솔에서 window.generateOpenAIText("안녕?") 처럼 호출 가능
window.generateOpenAIText = generateOpenAIText;