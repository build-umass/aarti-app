import cors from 'cors';
import { Router } from 'express';
import { requireAdmin } from './auth';
import {
    createQuizItem,
    updateQuizItem,
    deleteQuizItem,
    getAllQuizItems,
    getQuizItemsByTopic,
    getQuizItemById,
    createResource,
    getAllResources,
    getResourceById,
    getResourceByTitle,
    updateResource,
    deleteResource,
    publishResource,
    uploadResource,
    resourceUploadMiddleware,
    getContent,
} from './controllers';

const router = Router();

// The app's web build reads this from any origin.
router.use('/content', cors());
router.get('/content', getContent);

// Everything below, drafts included, is for the admin site alone.
router.use(cors({ origin: process.env.ADMIN_ORIGIN ?? 'http://localhost:3000', credentials: true }), requireAdmin);

router.post('/quiz', createQuizItem);
router.put('/quiz/:id', updateQuizItem);
router.delete('/quiz/:id', deleteQuizItem);
router.get('/quiz', getAllQuizItems);
router.get('/quiz/topic/:topic', getQuizItemsByTopic);
router.get('/quiz/:id', getQuizItemById);

router.get('/resource', getAllResources);
router.post('/resource', createResource);
router.post('/resource/upload', resourceUploadMiddleware, uploadResource);
router.get('/resource/title/:title', getResourceByTitle);
router.get('/resource/:id', getResourceById);
router.put('/resource/:id', updateResource);
router.delete('/resource/:id', deleteResource);
router.post('/resource/:id/publish', publishResource);

export default router;
