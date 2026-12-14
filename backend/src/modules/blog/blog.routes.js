const express = require('express');
const controller = require('./blog.controller');
const authenticate = require('../../middlewares/auth.middleware');
const role = require('../../middlewares/role.middleware');

const router = express.Router();

router.get('/', controller.getBlogs);
router.get('/categories', controller.getCategories);
router.post('/categories', authenticate, role('admin', 'superadmin'), controller.createCategory);
router.delete('/categories', authenticate, role('admin', 'superadmin'), controller.deleteCategory);
router.get('/admin/all', controller.getAllBlogs);
router.get('/:id', controller.getBlogById);
router.post('/', controller.createBlog);
router.put('/:id', controller.updateBlog);
router.delete('/:id', controller.deleteBlog);

module.exports = router;
