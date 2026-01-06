
import { GoogleGenerativeAI, SchemaType } from "https://esm.run/@google/generative-ai";

// API 키 입력
const genAI = new GoogleGenerativeAI("");

const genreSelect = document.getElementById("genreSelect");
const moodSelect  = document.getElementById("moodSelect");

const GENRE_MAP = {
  random: "장르는 랜덤으로 다양하게",
  citypop: "시티팝(City Pop) 중심으로",
  rock: "J-Rock/밴드 사운드 중심으로",
  idol: "J-POP 아이돌 계열 중심으로",
  vocaloid: "보컬로이드 ex) deco*27 등 중심으로",
  hiphop: "힙합/R&B 중심으로",
  electronic: "일렉트로닉/댄스 중심으로",
  ballad: "발라드/서정적인 곡 중심으로",
  anime: "애니메이션 / 서브 컬쳐 중심으로",
  indie: "인디/얼터너티브 계열 중심으로",
};

const MOOD_MAP = {
  any: "무드는 상관없음",
  chill: "잔잔하고 감성적인 무드",
  hype: "신나고 에너지 넘치는 무드",
  dark: "어둡고 몽환적인 무드",
  romantic: "로맨틱/설레는 무드",
  focus: "집중/작업용으로 좋은 무드",
};

// json 구조 커스텀하기
const schema = {
  description: "J-POP artists recommend",
  type: SchemaType.ARRAY,
  items: {
    type: SchemaType.OBJECT,
    properties: {
      singer: { type: SchemaType.STRING, nullable: false },
      singer_en: { type: SchemaType.STRING, nullable: false },
      songs: {
        type: SchemaType.ARRAY,
        nullable: false,
        items: {
          type: SchemaType.OBJECT,
          properties: {
            title: { type: SchemaType.STRING, nullable: false },
            score: { type: SchemaType.NUMBER, nullable: false },
            query: { type: SchemaType.STRING, nullable: false },
          },
          required: ["title", "score", "query"],
        },
      },
    },
    required: ["singer", "singer_en", "songs"],
  },
};


const artistEl = document.getElementById("artists");
const btn = document.getElementById("geminiBtn")

// 3) 화면에 찍을 HTML을 만드는 함수 (데이터 -> HTML)
function renderArtists(data) {
  artistEl.innerHTML = data.map((artist, ai) => {
    const songsHtml = (artist.songs ?? []).slice(0, 3).map((s, si) => `
      <article class="song">
        <div class="song__cover" id="cover-${ai}-${si}"></div>
        <p class="song__meta">${s.title} - ⭐ ${s.score}</p>
      </article>
    `).join("");

    return `
      <section class="artist">
        <header class="artist__head">
          <div class="artist__avatar" id="avatar-${ai}"></div>
          <div class="artist__names">
            <h2 class="artist__name--jp">${artist.singer}</h2>
            <p class="artist__name--en">${artist.singer_en}</p>
          </div>
        </header>

        <div class="songs">${songsHtml}</div>
      </section>
    `;
  }).join("");
}
async function fillImagesFromItunes(data) {
  // 각 아티스트마다
  for (let ai = 0; ai < data.length; ai++) {
    const artist = data[ai];

    // ✅ 아티스트 이미지(대체로 아티스트 검색)
    try {
      const aRes = await itunesSearchJSONP(artist.singer_en, "musicArtist", 1);
      const avatarEl = document.getElementById(`avatar-${ai}`);

      // musicArtist는 artwork 없을 때가 많아서, 없으면 song 검색으로 fallback
      if (aRes?.results?.[0]?.artworkUrl100) {
        setBgImage(avatarEl, aRes.results[0].artworkUrl100.replace("100x100bb", "600x600bb"));
      } else {
        const fallback = await itunesSearchJSONP(artist.singer_en, "song", 1);
        const img = fallback?.results?.[0]?.artworkUrl100;
        if (img) setBgImage(avatarEl, img.replace("100x100bb", "600x600bb"));
      }
    } catch (e) {
      // 아바타 못 가져오면 그냥 회색 유지
    }

    // ✅ 곡 커버 (query로 song 검색)
    const songs = (artist.songs ?? []).slice(0, 3);
    for (let si = 0; si < songs.length; si++) {
      const song = songs[si];
      const coverEl = document.getElementById(`cover-${ai}-${si}`);
      try {
        const sRes = await itunesSearchJSONP(song.query, "song", 1);
        const img = sRes?.results?.[0]?.artworkUrl100;
        if (img) setBgImage(coverEl, img.replace("100x100bb", "600x600bb"));
      } catch (e) {}
    }
  }
}


function itunesSearchJSONP(term, entity = "song", limit = 1) {
  return new Promise((resolve, reject) => {
    const cb = "cb_" + Math.random().toString(36).slice(2);
    const url =
      `https://itunes.apple.com/search?term=${encodeURIComponent(term)}` +
      `&entity=${encodeURIComponent(entity)}` +
      `&limit=${limit}` +
      `&callback=${cb}`;

    window[cb] = (data) => {
      resolve(data);
      delete window[cb];
      script.remove();
    };

    const script = document.createElement("script");
    script.src = url;
    script.onerror = () => {
      reject(new Error("iTunes JSONP failed"));
      delete window[cb];
      script.remove();
    };
    document.body.appendChild(script);
  });
}

function setBgImage(el, imgUrl) {
  if (!el || !imgUrl) return;
  el.style.backgroundImage = `url("${imgUrl}")`;
  el.style.backgroundSize = "cover";
  el.style.backgroundPosition = "center";
}



async function generate({ genre = "random", mood = "any" } = {}) {
  try {
    const model = genAI.getGenerativeModel({
      model: "gemini-2.0-flash",
      generationConfig: {
        temperature: 1,
        maxOutputTokens: 1000,
        responseMimeType: "application/json",
        responseSchema: schema,
      },
    });

    const genreText = GENRE_MAP[genre] ?? GENRE_MAP.random;
    const moodText  = MOOD_MAP[mood] ?? MOOD_MAP.any;

    const prompt = `
J-POP 아티스트 3명을 추천해줘.
조건: ${genreText}, 그리고 ${moodText}.
각 아티스트마다 곡 3개 추천해줘.
각 곡은 별점 score(0~5, 소수 1자리 가능)를 넣어.
query는 반드시 "곡명(원문) - 아티스트(영문)" 형식으로 작성해줘.
곡명은 반드시 원문 그대로 적어줘.
    `.trim();

    const result = await model.generateContent(prompt);
    const response = await result.response;

    const Response = JSON.parse(response.text());
    console.log("결과 데이터:", Response);

    renderArtists(Response);
    await fillImagesFromItunes(Response);

  } catch (error) {
    console.error("오류 발생:", error);
  }
}


// 처음엔 중앙
document.body.classList.add("is-landing");

btn.addEventListener("click", async () => {
  document.body.classList.remove("is-landing");
  document.body.classList.add("is-app");

  btn.disabled = true;
  const prevText = btn.textContent;
  btn.textContent = "추천 생성중...";

  const genre = genreSelect?.value ?? "random";
  const mood  = moodSelect?.value ?? "any";

  try {
    await generate({ genre, mood });
  } catch (e) {
    console.error(e);
  } finally {
    btn.disabled = false;
    btn.textContent = "다시 추천하기"; // prevText로 복구하고 싶으면 prevText 써도 됨
  }
});


