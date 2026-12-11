# QuizForge — Turn Your Notes into Quizzes

QuizForge is a student-friendly study application designed to make exam preparation easier. It helps students turn their lecture notes into practice quizzes and organize their study activities through a task management system.

**Live Demo:** https://kubrashams.github.io/quizforge/
linkedin:https://lnkd.in/p/gjrYZ6vi

---

## 📌 Problem Statement

Students often have lengthy lecture notes and limited time to prepare for examinations. Creating practice questions manually is time-consuming, and keeping track of study activities can also be difficult.

QuizForge addresses these problems by providing a platform where students can generate practice quizzes, review their performance, and manage their study tasks.

## 💡 Our Solution

QuizForge provides an interactive study environment that combines quiz generation with task management.

Students can upload or paste notes, select quiz settings, practice MCQs, review their results, and organize their study goals using the My Tasks feature.

## ✨ Features

### 1. Notes Upload and Extraction
- Upload notes in PDF, DOCX, and TXT formats.
- Extract text from uploaded documents.
- Paste study notes directly into the application.
- Preview extracted notes before generating a quiz.

### 2. AI Quiz Generation
- Generate multiple-choice questions from study notes.
- Select subjects:
  - Machine Learning
  - Database
  - Artificial Intelligence
  - Compiler Construction
- Choose quiz difficulty.
- Select the desired number of questions.
- Connect supported AI services through the backend integration.

### 3. Interactive Quiz System
- Answer multiple-choice questions.
- Navigate between questions.
- Use the quiz timer.
- Get feedback on answers.
- View final scores and percentages.
- Review correct answers.
- Try quizzes again.

### 4. My Tasks — Study Task Manager

QuizForge also includes a task management feature to help students organize their study activities.

- Add personal study tasks.
- Write task descriptions.
- Select a subject.
- Set task priority: Low, Medium, or High.
- Set due dates.
- Edit existing tasks.
- Delete tasks.
- Mark tasks as completed or pending.
- View total, completed, and pending tasks.
- Track overall task completion progress.
- Save tasks using browser local storage.
- Generate study-task suggestions from uploaded or pasted notes.

### 5. Task Progress Dashboard
- Display total tasks.
- Display completed tasks.
- Display pending tasks.
- Show overall progress percentage.
- Track study task completion.

### 6. Backend and API Integration
- Python-based backend using `server.py`.
- Groq API integration support.
- API request handling through the backend.
- API credentials are kept outside public frontend code.

### 7. Responsive User Interface
- Student-friendly interface.
- Light and dark theme support.
- Organized quiz and task sections.
- Responsive layout for different screen sizes.

---

## 🛠️ Technology Stack

| Technology | Purpose |
|---|---|
| HTML | Application structure |
| CSS | Styling and responsive interface |
| JavaScript | Quiz logic and task management |
| Python | Backend server |
| Groq API | AI-powered generation integration |
| PDF.js | Extracting text from PDF files |
| Mammoth.js | Extracting text from DOCX files |
| Local Storage | Saving study tasks and browser data |
| GitHub | Version control |
| GitHub Pages | Frontend deployment |

---

## 🚀 How to Run Locally

### Frontend Setup

1. Clone or download this repository.
2. Open the `quizforge` folder in Visual Studio Code.
3. Install the Live Server extension if it is not already installed.
4. Open `index.html`.
5. Right-click and select **Open with Live Server**.
6. Select a subject.
7. Upload or paste your study notes.
8. Choose difficulty and question count.
9. Generate a quiz and start practicing.
10. Open My Tasks to manage your study activities.

### Backend Setup

1. Make sure Python is installed.
2. Open the project folder in VS Code.
3. Configure your Groq API key as an environment variable named `GROQ_API_KEY`.
4. Start the backend using:

```bash
python server.py
```

5. Keep the backend running while using features that require the local API server.

**Important:** The GitHub Pages deployment hosts the frontend. The local Python backend must be hosted separately for online visitors to use backend-dependent API features.

### Security

- Never upload `.env` files.
- Never hardcode API keys in public JavaScript files.
- Keep API credentials in environment variables.
- Use `.gitignore` to exclude private configuration files.

---

## 📁 Project Structure

```text
quizforge/
│
├── index.html
├── style.css
├── script.js
├── server.py
├── test_groq.py
├── README.md
├── .gitignore
└── .env                 # Private - not uploaded to GitHub
```

---

## 👥 Team Members

**Team Name:** QuizForge Team

| Name | Student ID | Role |
|---|---|---|
| Kubra Shams | 023-24-0004 | Product Lead / Frontend |
| Kanwal Gul | 023-24-0001 | Frontend - UI |
| Sineha Kumari | 023-24-0024 | Logic / Testing |

---

## 🤖 AI Log

AI tools were used as development assistants. Their suggestions were tested and adjusted during implementation.

| AI Tool | What We Used It For | What We Learned |
|---|---|---|
| ChatGPT | JavaScript quiz generation | Generated questions needed validation and improvement. |
| ChatGPT | Question display and formatting | We improved question readability and presentation. |
| ChatGPT | Quiz navigation and results | We tested and improved quiz navigation and retry functionality. |
| ChatGPT | HTML and CSS improvements | We aligned interface styling with application functionality. |
| ChatGPT | Task management implementation | We added task creation, editing, deletion, completion, and progress tracking. |
| AI development assistance | Backend and API integration | We learned about API requests and keeping credentials secure. |

---

## 📝 Individual Reflections

### Kubra Shams

**What I personally built and learned:**

I worked on the JavaScript part of QuizForge, including subject selection, notes upload functionality, quiz generation, and task management. I also worked on integrating the backend and AI API functionality. I learned how JavaScript makes a web application interactive and how to handle user input, generate questions, manage tasks, and debug problems during development.

**Where AI helped and where it misled me:**

AI helped me write code faster, understand errors, and improve the application. However, some initial code generated fewer questions than selected, and some questions were too long. I tested the application, identified these issues, and improved the code.

**What I would change about our teamwork:**

I would divide tasks more clearly from the beginning, test each feature earlier, and communicate progress more frequently to make better use of hackathon time.

### Kanwal Gul

**What I personally built and learned:**

I contributed to the HTML structure of QuizForge, including organizing the page elements and creating the basic structure of the user interface. I learned how HTML provides the foundation of a web application and how proper page structure improves usability.

**Where AI helped and where it misled me:**

AI helped us brainstorm ideas and speed up development, but its initial suggestions sometimes needed testing, correction, and improvement before they worked as expected.

**What I would change about our teamwork:**

I would plan tasks in advance, assign responsibilities clearly, and make sure every team member contributes code and tests their part.

### Sineha Kumari

**What I personally built and learned:**

I contributed to the CSS styling of QuizForge, including the visual appearance, layout, and presentation of the application. I learned how CSS works with HTML to create a user-friendly interface and how styling can improve the overall user experience.

**Where AI helped and where it misled me:**

AI helped us with coding suggestions and troubleshooting. I learned that AI-generated code should always be checked, tested, and understood instead of blindly accepting it.

**What I would change about our teamwork:**

I would improve coordination between team members, divide the workload efficiently, and keep testing and communication consistent throughout the project.

---

## 🔮 Future Improvements

- More intelligent and context-aware question generation.
- Additional question types, such as True/False.
- Improved quiz history and performance analytics.
- Cloud-based task synchronization.
- User accounts and saved quiz results.
- AI-powered personalized study planning.
- Improved mobile experience.

---

## 📚 Learning Outcomes

Through this project, we gained practical experience in:

- Building a web application using HTML, CSS, and JavaScript.
- Extracting text from different document formats.
- Implementing interactive quiz functionality.
- Managing study tasks and tracking progress.
- Working with Python backend development.
- Understanding API integration.
- Debugging and improving application logic.
- Using AI tools during software development.
- Managing a project using GitHub.

---

**QuizForge — Making exam preparation easier, one quiz at a time!**

Developed as part of the **Build Like a Pro: 3-Hour Mini Hackathon**.
