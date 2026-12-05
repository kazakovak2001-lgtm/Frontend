// Shared dropdown state for tests
// This module provides mutable state that can be accessed from mocks
let _isOpen = false;

export const dropdownState = {
  get open() { return _isOpen; },
  set open(val: boolean) { _isOpen = val; },
};

export const resetDropdownState = () => {
  _isOpen = false;
};