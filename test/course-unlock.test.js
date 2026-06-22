const assert = require('node:assert/strict');
const test = require('node:test');

const {
  _test: {
    getVisiblePathLimitForUser,
    isCourseLockedForUser,
    isCoursePathVisibleForUser,
  },
} = require('../src/controllers/courseController');

const makeCourse = (path, order) => ({
  _id: `path-${path}-course-${order}`,
  path,
  order,
});

test('hides path 2 until every active course in path 1 is completed', () => {
  const path1Courses = Array.from({ length: 18 }, (_item, index) =>
    makeCourse(1, index + 1),
  );
  const path2Order1 = makeCourse(2, 1);
  const allCourses = [...path1Courses, path2Order1];
  const first17Completed = path1Courses
    .slice(0, 17)
    .map((course) => course._id);

  const visiblePathBeforeFullCompletion = getVisiblePathLimitForUser(
    allCourses,
    first17Completed,
  );

  assert.equal(visiblePathBeforeFullCompletion, 1);
  assert.equal(
    isCoursePathVisibleForUser(path2Order1, visiblePathBeforeFullCompletion),
    false,
  );
  assert.equal(
    isCourseLockedForUser(
      path2Order1,
      allCourses,
      first17Completed,
      visiblePathBeforeFullCompletion,
    ),
    true,
  );
});

test('opens path 2 order 1 after path 1 is fully completed', () => {
  const path1Courses = Array.from({ length: 18 }, (_item, index) =>
    makeCourse(1, index + 1),
  );
  const path2Order1 = makeCourse(2, 1);
  const allCourses = [...path1Courses, path2Order1];
  const completedPath1 = path1Courses.map((course) => course._id);

  const visiblePathAfterFullCompletion = getVisiblePathLimitForUser(
    allCourses,
    completedPath1,
  );

  assert.equal(visiblePathAfterFullCompletion, 2);
  assert.equal(
    isCoursePathVisibleForUser(path2Order1, visiblePathAfterFullCompletion),
    true,
  );
  assert.equal(
    isCourseLockedForUser(
      path2Order1,
      allCourses,
      completedPath1,
      visiblePathAfterFullCompletion,
    ),
    false,
  );
});

test('keeps later paths hidden until the current path is completed', () => {
  const path1Courses = [makeCourse(1, 1), makeCourse(1, 2)];
  const path2Courses = [makeCourse(2, 1), makeCourse(2, 2)];
  const path3Order1 = makeCourse(3, 1);
  const allCourses = [...path1Courses, ...path2Courses, path3Order1];
  const completedPath1AndOnePath2Course = [
    ...path1Courses,
    path2Courses[0],
  ].map((course) => course._id);

  const visiblePathLimit = getVisiblePathLimitForUser(
    allCourses,
    completedPath1AndOnePath2Course,
  );

  assert.equal(visiblePathLimit, 2);
  assert.equal(isCoursePathVisibleForUser(path3Order1, visiblePathLimit), false);
});
