
const API = "https://api.dictionaryapi.dev/api/v2/entries/en/";

let wordbook = JSON.parse(
    localStorage.getItem("dict:wordbook") || "[]"
);

let cache = JSON.parse(
    localStorage.getItem("dict:cache") || "{}"
);

let recent = [];
let currentWord = null;
let quizQuestions = [];
let quizIndex = 0;
let score = 0;

// Save data
function saveData() {
    localStorage.setItem(
        "dict:wordbook",
        JSON.stringify(wordbook)
    );

    localStorage.setItem(
        "dict:cache",
        JSON.stringify(cache)
    );
}

// Change sections
function showSection(id) {
    document.querySelectorAll(".section").forEach(s => {
        s.classList.add("hidden");
    });

    document.getElementById(id).classList.remove("hidden");

    if (id === "wordbook") displayWords();
    if (id === "revision") showRevision();
}

// Search word
async function lookup(word) {
    const key = word.trim().toLowerCase();

    if (!key) return null;

    // Check cache
    if (
        cache[key] &&
        Date.now() - cache[key].fetchedAt < 7 * 86400000
    ) {
        return cache[key].data;
    }

    try {
        const response = await fetch(
            API + encodeURIComponent(key)
        );

        if (response.status === 404) {
            return { error: "No entry found for '" + key + "'." };
        }

        if (response.status === 429) {
            return { error: "Too many requests. Try again later." };
        }

        if (!response.ok) throw new Error("Network error");

        const data = await response.json();

        const result = normalise(data);

        cache[key] = {
            data: result,
            fetchedAt: Date.now()
        };

        saveData();

        return result;

    } catch (error) {
        if (cache[key]) return cache[key].data;

        return {
            error: "Internet unavailable. No cached entry found.",
            offline: true
        };
    }
}

// Normalize API response
function normalise(data) {
    const entry = data[0];

    let definitions = [];

    entry.meanings.forEach(meaning => {
        meaning.definitions.forEach(item => {
            definitions.push({
                part: meaning.partOfSpeech,
                definition: item.definition || "No definition",
                example: item.example || "No example available",
                synonyms: [
                    ...(meaning.synonyms || []),
                    ...(item.synonyms || [])
                ],
                antonyms: [
                    ...(meaning.antonyms || []),
                    ...(item.antonyms || [])
                ]
            });
        });
    });

    return {
        word: entry.word,
        phonetic: entry.phonetic || "",
        audio: entry.phonetics.find(p => p.audio)?.audio || "",
        definitions: definitions
    };
}

// Search button
async function searchWord(word) {
    const input = document.getElementById("searchInput");

    word = word || input.value.trim();

    if (!word) {
        alert("Please enter a word!");
        return;
    }

    document.getElementById("suggestions").innerHTML = "";
    document.getElementById("result").innerHTML = "Searching...";

    const data = await lookup(word);

    if (!data) return;

    if (data.error) {
        document.getElementById("result").innerHTML =
            `<p>${data.error}</p>`;
        return;
    }

    currentWord = data;

    recent.unshift(word);
    recent = [...new Set(recent)].slice(0, 5);

    document.getElementById("recent").innerHTML =
        recent.map(w =>
            `<span class="chip" onclick="searchWord('${w}')">${w}</span>`
        ).join("");

    displayResult(data);
}

// Display dictionary result
function displayResult(data) {
    let html = `
        <h2>${data.word}</h2>
        <p>${data.phonetic}</p>
    `;

    if (data.audio) {
        html += `
            <audio controls src="${data.audio}">
                Your browser does not support audio.
            </audio>
        `;
    } else {
        html += "<p>Audio unavailable</p>";
    }

    data.definitions.forEach((item, index) => {
        html += `
            <div class="definition">
                <h3>${index + 1}. ${item.part}</h3>
                <p>${item.definition}</p>
                <p><b>Example:</b> ${item.example}</p>
                <p><b>Synonyms:</b>
                    ${item.synonyms.map(s =>
                        `<span class="chip"
                        onclick="searchWord('${s}')">${s}</span>`
                    ).join("")}
                </p>
                <p><b>Antonyms:</b>
                    ${item.antonyms.map(s =>
                        `<span class="chip"
                        onclick="searchWord('${s}')">${s}</span>`
                    ).join("")}
                </p>
            </div>
        `;
    });

    html += `
        <input id="note" placeholder="Write a personal note">
        <input id="tag" placeholder="Enter a tag">

        <button onclick="saveWord()">Save Word</button>
    `;

    document.getElementById("result").innerHTML = html;
}

// Save word
function saveWord() {
    if (!currentWord) return;

    if (wordbook.some(w => w.word === currentWord.word)) {
        alert("Word already saved!");
        return;
    }

    wordbook.push({
        word: currentWord.word,
        meaning: currentWord.definitions[0]?.definition || "",
        phonetic: currentWord.phonetic,
        note: document.getElementById("note").value,
        tags: document.getElementById("tag").value,
        addedAt: new Date().toISOString(),
        box: 1,
        nextReview: new Date().toISOString()
    });

    saveData();

    alert("Word saved successfully!");
}

// Display wordbook
function displayWords() {
    const container = document.getElementById("savedWords");

    if (wordbook.length === 0) {
        container.innerHTML = "<p>No saved words yet.</p>";
        return;
    }

    container.innerHTML = wordbook.map(w => `
        <div class="word-card">
            <h3>${w.word}</h3>
            <p>${w.meaning}</p>
            <p>Note: ${w.note || "No note"}</p>
            <p>Tag: ${w.tags || "No tag"}</p>
            <button onclick="removeWord('${w.word}')">Delete</button>
        </div>
    `).join("");
}

// Delete word
function removeWord(word) {
    wordbook = wordbook.filter(w => w.word !== word);
    saveData();
    displayWords();
}

// Export CSV
function exportWords() {
    const rows = [
        ["Word", "Meaning", "Note", "Tag"],
        ...wordbook.map(w => [
            w.word, w.meaning, w.note, w.tags
        ])
    ];

    const csv = rows.map(row =>
        row.map(value =>
            `"${String(value).replace(/"/g, '""')}"`
        ).join(",")
    ).join("\n");

    downloadFile(csv, "wordbook.csv", "text/csv");
}

// Export JSON
function exportJSON() {
    downloadFile(
        JSON.stringify(wordbook, null, 2),
        "wordbook.json",
        "application/json"
    );
}

function downloadFile(content, filename, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();

    URL.revokeObjectURL(url);
}

// Revision mode
let revisionIndex = 0;
let revealed = false;

function showRevision() {
    const container = document.getElementById("revisionCard");

    if (wordbook.length === 0) {
        container.innerHTML = "<p>No words to revise!</p>";
        return;
    }

    revisionIndex = revisionIndex % wordbook.length;
    revealed = false;

    const w = wordbook[revisionIndex];

    container.innerHTML = `
        <h2>${w.word}</h2>
        <button onclick="revealMeaning()">Reveal Meaning</button>
        <div id="meaning"></div>
    `;
}

function revealMeaning() {
    const w = wordbook[revisionIndex];

    revealed = true;

    document.getElementById("meaning").innerHTML = `
        <p>${w.meaning}</p>
        <button onclick="gradeWord(5)">Known</button>
        <button onclick="gradeWord(3)">Unsure</button>
        <button onclick="gradeWord(1)">Unknown</button>
    `;
}

function gradeWord(rating) {
    const w = wordbook[revisionIndex];

    if (rating === 5) {
        w.box = Math.min(5, w.box + 1);
    } else if (rating === 3) {
        w.box = Math.max(1, w.box);
    } else {
        w.box = 1;
    }

    const days = { 1: 1, 2: 2, 3: 4, 4: 8, 5: 16 };

    const next = new Date();
    next.setDate(next.getDate() + days[w.box]);

    w.nextReview = next.toISOString();

    saveData();

    revisionIndex++;
    showRevision();
}

// Quiz mode
function startQuiz() {
    if (wordbook.length < 4) {
        document.getElementById("quizArea").innerHTML =
            "<p>Save at least 4 words to start the quiz.</p>";
        return;
    }

    quizQuestions = [...wordbook]
        .sort(() => Math.random() - 0.5)
        .slice(0, 10);

    quizIndex = 0;
    score = 0;

    showQuestion();
}

function showQuestion() {
    if (quizIndex >= quizQuestions.length) {
        document.getElementById("quizArea").innerHTML =
            `<h3>Quiz Completed!</h3>
             <p>Your Score: ${score}/${quizQuestions.length}</p>`;
        return;
    }

    const question = quizQuestions[quizIndex];

    let options = [
        question.meaning,
        ...wordbook
            .filter(w => w.word !== question.word)
            .sort(() => Math.random() - 0.5)
            .slice(0, 3)
            .map(w => w.meaning)
    ];

    options.sort(() => Math.random() - 0.5);

    document.getElementById("quizArea").innerHTML = `
        <h3>What is the meaning of "${question.word}"?</h3>
        ${options.map(option => `
            <button onclick="checkAnswer(${JSON.stringify(option)})">
                ${option}
            </button>
        `).join("")}
    `;
}

function checkAnswer(answer) {
    if (answer === quizQuestions[quizIndex].meaning) {
        score++;
    }

    quizIndex++;
    showQuestion();
}

// Suggestions
const commonWords = [
    "apple", "beautiful", "brave", "calm",
    "creative", "dictionary", "education",
    "freedom", "generous", "happy",
    "knowledge", "love", "motivate",
    "nature", "peace", "success",
    "wonderful", "wisdom", "ubiquitous"
];

const input = document.getElementById("searchInput");

input.addEventListener("input", function () {
    const value = this.value.toLowerCase().trim();

    const matches = commonWords
        .filter(word => word.startsWith(value))
        .slice(0, 8);

    document.getElementById("suggestions").innerHTML =
        matches.map(word => `
            <div class="suggestion"
                onclick="searchWord('${word}')">
                ${word}
            </div>
        `).join("");
});

// Keyboard navigation
input.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
        searchWord();
    }
});

// Initial display
displayWords();
