export interface QuizItem {
    id: number;
    topic: string;
    title: string;
    question: string;
    options: Array<string>;
    correctAnswer: string;
    feedback: string;
}

export interface Resource {
    id: number;
    topic: string;
    title: string;
    content: string;
    isPublished?: boolean;
}
